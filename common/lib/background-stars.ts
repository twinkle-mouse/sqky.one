import { getCollection } from "astro:content";
import { Bezier } from "bezier-js";
import { absolutize, parsePath, serialize } from "path-data-parser";
import { uniformInt } from "pure-rand/distribution/uniformInt";
import { xoroshiro128plus } from "pure-rand/generator/xoroshiro128plus";
import Voronoi from "voronoi";

export type StaticStar = {
    id: string;
    x: number;
    y: number;
    angle: number;
};

export type Star = StaticStar & {
    distSq: number;
    animTarget?: StaticStar;
    renderState?: {
        path: string;
        bezierPath: string;
        points: { x: number; y: number }[];
        diffs: { x: number; y: number; angle: number }[];
    };
};

function cloneStaticStar(star: StaticStar) {
    return {
        id: star.id,
        x: star.x,
        y: star.y,
        angle: star.angle,
    };
}

function getDistSq(a: { x: number; y: number }, b: { x: number; y: number }) {
    return Math.pow(a.x - b.x, 2) + Math.pow(a.y - b.y, 2);
}

function inBounds(n: number | undefined) {
    if (n === undefined) {
        return false;
    } else {
        return n >= 0 && n <= bgSize;
    }
}

function swapTargets(a: Star, b: Star) {
    if (!a.animTarget || !b.animTarget) return;

    const temp = b.animTarget;
    b.animTarget = cloneStaticStar(a.animTarget);
    a.animTarget = cloneStaticStar(temp);

    a.distSq = getDistSq(a, a.animTarget);
    b.distSq = getDistSq(b, b.animTarget);
}

function tryAndSwap(
    stars: Star[],
    swappedIds: Set<string>,
    triggerCond: (distSq: number) => boolean,
    swapCond: (distSq: number) => boolean,
    checkCondList: ((candidate: Star, star: Star) => boolean)[],
    adjustDistRequirement?: (lastDistSq: number) => number,
) {
    let swappedAnything = false;

    for (const start of stars) {
        if (start.animTarget === undefined || !triggerCond(start.distSq)) continue;

        const end = start.animTarget;

        let currentDistSq = start.distSq;
        let lastDistSq = currentDistSq;
        let foundTimes = 0;
        let endToSwap: Star | undefined = undefined;
        function check(cond: (candidate: Star, star: Star) => boolean): Star | undefined {
            let result: Star | undefined = undefined;

            for (const candidate of stars) {
                if (!swappedIds.has(candidate.id) && candidate.id !== start.id) {
                    if (cond(candidate, start)) {
                        const distSqA = getDistSq(candidate, start);
                        const distSqB = getDistSq(candidate, end);

                        if (distSqA < currentDistSq && distSqB < currentDistSq && swapCond(distSqA) && swapCond(distSqB)) {
                            const distSq = Math.pow((Math.sqrt(distSqA) + Math.sqrt(distSqB)) / 2, 2);
                            currentDistSq = distSq;
                            lastDistSq = distSq;
                            result = candidate;
                        }
                    }
                }
            }

            return result;
        }

        for (const checkCond of checkCondList) {
            const result = check(checkCond);
            if (result) {
                foundTimes++;
            }
            endToSwap = result ?? endToSwap;

            // raise the bar for each successive attempt
            if (adjustDistRequirement && foundTimes > 0) {
                let adjustedDistSq = lastDistSq;
                for (let i = 0; i < foundTimes; i++) {
                    adjustedDistSq = adjustDistRequirement(adjustedDistSq);
                }
                currentDistSq = adjustedDistSq;
            }
        }

        if (!endToSwap) continue;

        const startToSwap = stars.find((other) => other.animTarget && endToSwap.id === other.animTarget.id);
        if (!startToSwap) continue;

        swapTargets(start, startToSwap);
        swappedIds.add(endToSwap.id);

        swappedAnything = true;
    }

    return swappedAnything;
}

export const bgSize = 1024; // px
export const tileSize = 48; // px
const bgTiles = bgSize / tileSize;
const minDistSq = Math.pow(tileSize, 2);

export const sampleSize = 8;

export function generateStars(): Star[] {
    const rng = xoroshiro128plus(42069); // haha funny

    let stars: Star[] = [];

    {
        const voronoi = new Voronoi();
        const bbox = { xl: 0, xr: bgSize, yt: 0, yb: bgSize }; // xl is x-left, xr is x-right, yt is y-top, and yb is y-bottom
        const points = [];
        for (let i = 0; i < bgTiles / 2; i++) {
            for (let j = 0; j < bgTiles / 2; j++) {
                const x = uniformInt(rng, 0, bgSize * 1024) / 1024; // for decimals
                const y = uniformInt(rng, 0, bgSize * 1024) / 1024;
                points.push({ x, y });
            }
        }

        const diagram = voronoi.compute(points, bbox);
        for (const cell of diagram.cells) {
            // sort by distance to the center
            const sortPoint = { x: bgSize / 2, y: bgSize / 2 };
            cell.halfedges.sort((a, b) => getDistSq(a.getStartpoint(), sortPoint) - getDistSq(b.getStartpoint(), sortPoint));

            for (const halfedge of cell.halfedges) {
                const p = halfedge.getStartpoint();
                if (p.x > bbox.xl && p.y > bbox.yt && p.x <= bbox.xr && p.y <= bbox.yb) {
                    if (stars.every((other) => getDistSq(p, other) > minDistSq)) {
                        stars.push({
                            id: stars.length.toString(),
                            x: p.x,
                            y: p.y,
                            angle: halfedge.angle,
                            distSq: Infinity,
                        });
                    }
                }
            }
        }
    }

    {
        let count = 0;
        const baseIndex = stars.length;
        function duplicateAndTrim(dx: number, dy: number, filter: (x: number, y: number) => boolean) {
            const dupe: Star[] = [];

            for (const _star of stars) {
                const x = _star.x + dx;
                const y = _star.y + dy;

                if (filter(x, y)) {
                    dupe.push({
                        id: (baseIndex + count).toString(),
                        x,
                        y,
                        angle: _star.angle,
                        distSq: Infinity,
                    });
                    count++;
                }
            }

            return dupe;
        }

        const dupeThreshold = bgSize * 0.5;
        function filterPos(n: number) {
            return n <= bgSize + dupeThreshold;
        }
        function filterNeg(n: number) {
            return n >= 0 - dupeThreshold;
        }

        stars = [
            ...stars, // 0, 0
            ...duplicateAndTrim(-bgSize, -bgSize, (x, y) => filterNeg(x) && filterNeg(y)),
            ...duplicateAndTrim(-bgSize, 0, (x) => filterNeg(x)),
            ...duplicateAndTrim(-bgSize, bgSize, (x, y) => filterNeg(x) && filterPos(y)),
            ...duplicateAndTrim(0, -bgSize, (_, y) => filterNeg(y)),
            ...duplicateAndTrim(0, bgSize, (_, y) => filterPos(y)),
            ...duplicateAndTrim(bgSize, -bgSize, (x, y) => filterPos(x) && filterNeg(y)),
            ...duplicateAndTrim(bgSize, 0, (x) => filterPos(x)),
            ...duplicateAndTrim(bgSize, bgSize, (x, y) => filterPos(x) && filterPos(y)),
        ];
    }

    {
        const foundIds = new Set<string>();
        function populateTarget(cond: (candidate: Star, star: Star) => boolean) {
            for (const star of stars) {
                let target = star.animTarget;
                if (target) continue;

                for (const candidate of stars) {
                    if (!foundIds.has(candidate.id) && candidate.id !== star.id && cond(candidate, star)) {
                        if (target === undefined) {
                            target = candidate;
                        } else {
                            const distSq = getDistSq(candidate, star);
                            if (distSq < star.distSq) {
                                star.distSq = distSq;
                                target = candidate;
                            }
                        }
                    }
                }

                if (target) {
                    foundIds.add(target.id);
                    star.animTarget = cloneStaticStar(target);
                }
            }
        }

        populateTarget((candidate, star) => candidate.x >= star.x && candidate.y >= star.y);

        stars.sort((a, b) => a.x - b.x);
        stars.sort((a, b) => a.y - b.y);
        populateTarget((candidate, star) => candidate.x >= star.x && candidate.y >= star.y);

        const sortPoint = { x: -bgSize, y: -bgSize };
        stars.sort((a, b) => getDistSq(a, sortPoint) - getDistSq(b, sortPoint));
        populateTarget((candidate, star) => candidate.x >= star.x && candidate.y >= star.y);

        stars = stars.filter((star) => star.animTarget !== undefined);
    }

    {
        const swappedIds = new Set<string>();

        tryAndSwap(
            stars,
            swappedIds,
            (distSq) => distSq < minDistSq * 4,
            (distSq) => distSq > minDistSq * 2.5,
            [
                (candidate, star) => candidate.x >= star.x && candidate.y >= star.y,
                (candidate, star) => candidate.x >= star.x,
                (candidate, star) => candidate.y >= star.y,
            ],
            (lastDistSq) => lastDistSq * 1.5,
        );
        tryAndSwap(
            stars,
            swappedIds,
            (distSq) => distSq < minDistSq * 3,
            (distSq) => distSq > minDistSq * 1.5,
            [
                (candidate, star) => candidate.x >= star.x && candidate.y >= star.y,
                (candidate, star) => candidate.x >= star.x,
                (candidate, star) => candidate.y >= star.y,
            ],
            (lastDistSq) => lastDistSq * 1.3,
        );
        tryAndSwap(
            stars,
            swappedIds,
            (distSq) => distSq < minDistSq * 2,
            (distSq) => distSq > minDistSq,
            [
                (candidate, star) => candidate.x >= star.x && candidate.y >= star.y,
                (candidate, star) => candidate.x >= star.x,
                (candidate, star) => candidate.y >= star.y,
                () => true,
            ],
            (lastDistSq) => lastDistSq * 1.2,
        );
    }

    {
        const swappedIds = new Set<string>();

        const maxDist = Math.pow(tileSize * 4, 2);

        tryAndSwap(
            stars,
            swappedIds,
            (distSq) => distSq > maxDist,
            (distSq) => distSq > minDistSq,
            [
                (candidate, star) => candidate.x >= star.x && candidate.y >= star.y,
                (candidate, star) => candidate.x >= star.x,
                (candidate, star) => candidate.y >= star.y,
                () => true,
            ],
        );
    }

    {
        const swappedIds = new Set<string>();

        for (let i = 5; i >= 2; i--) {
            const maxDist = Math.pow(tileSize * 1.5 * i, 2);

            for (let k = 0; k < 8; k++) {
                if (
                    !tryAndSwap(
                        stars,
                        swappedIds,
                        (distSq) => distSq > maxDist,
                        (distSq) => distSq > minDistSq / 2,
                        [
                            (candidate, star) => candidate.x >= star.x && candidate.y >= star.y,
                            (candidate, star) => candidate.x >= star.x,
                            (candidate, star) => candidate.y >= star.y,
                            () => true,
                        ],
                        (lastDistSq) => lastDistSq * 1.2,
                    )
                ) {
                    break;
                }
            }

            swappedIds.clear();
        }
    }

    function cleanup() {
        // filter out out-of-bounds stars
        stars = stars.filter((star) => (inBounds(star.x) && inBounds(star.y)) || (inBounds(star.animTarget?.x) && inBounds(star.animTarget?.y)));

        // remove stars without an animation target
        {
            let lastLength = Infinity;
            while (true) {
                stars = stars = stars.filter((star) => star.animTarget !== undefined);
                if (lastLength == stars.length) break;
                lastLength = stars.length;
            }
        }

        // filter out stars that pop into existence inside of the visible frame
        {
            let lastLength = Infinity;
            while (true) {
                stars = stars.filter(
                    (star) => !(inBounds(star.x) && inBounds(star.y)) || stars.find((other) => other.animTarget?.id === star.id) !== undefined,
                );
                if (lastLength == stars.length) break;
                lastLength = stars.length;
            }
        }
    }

    cleanup();

    {
        // create middle points for animation paths that are too long

        const maxDistSq = Math.pow(tileSize * 12, 2);
        const stepsAdded: Star[] = [];
        for (const star of stars) {
            const target = star.animTarget;
            if (target) {
                const distSq = getDistSq(star, target);
                if (distSq > maxDistSq) {
                    const baseIndex = stars.length + stepsAdded.length;
                    const steps = [];

                    const n = Math.ceil(distSq / maxDistSq);

                    const stepX = (target.x - star.x) / n;
                    const stepY = (target.y - star.y) / n;

                    // one less because the last one is on the original endpoint
                    for (let i = 1; i < n; i++) {
                        const x = star.x + stepX * i;
                        const y = star.y + stepY * i;
                        steps.push({
                            id: (baseIndex + i - 1).toString(),
                            x,
                            y,
                            angle: star.angle,
                            distSq: Infinity,
                        });
                    }

                    // one less because the last one is on the original endpoint
                    let curr = star;
                    for (let i = 0; i < n - 1; i++) {
                        curr.animTarget = steps[i];
                        curr.distSq = getDistSq(curr, curr.animTarget);
                        curr = steps[i];
                    }
                    curr.animTarget = target;
                    curr.distSq = getDistSq(curr, curr.animTarget);

                    stepsAdded.push(...steps);
                }
            }
        }
        stars.push(...stepsAdded);
    }

    cleanup();

    for (const star of stars) {
        const target = star.animTarget;
        if (!target) continue;

        const { x: ox, y: oy, angle } = star;
        const { x: ex, y: ey } = target;
        const p0 = { x: ox, y: oy };
        const p3 = { x: ex, y: ey };
        const d1 = { x: Math.sin(angle), y: Math.cos(angle) };
        const d2 = { x: Math.sin(target.angle), y: Math.cos(target.angle) };

        const len = Math.sqrt(getDistSq(p3, p0));

        const p1 = {
            x: p0.x + d1.x * len * 0.5,
            y: p0.y + d1.y * len * 0.5,
        };
        const p2 = {
            x: p3.x - d2.x * len * 0.5,
            y: p3.y - d2.y * len * 0.5,
        };

        const b = new Bezier(p0, p1, p2, p3);

        const points = b.getLUT(sampleSize);
        const diffs = [];
        let lastPoint = points[0];
        let count = 1;
        for (const point of points.slice(1)) {
            const tan = b.derivative(count / sampleSize);

            diffs.push({
                x: point.x - lastPoint.x,
                y: point.y - lastPoint.y,
                angle: Math.atan2(tan.x, tan.y),
            });
            lastPoint = point;
            count++;
        }

        const roundPath = (n: number) => Math.round(n * 10) / 10;
        const starSegments = absolutize(
            parsePath("m0-4.15-1.346 2.732-3.004.437 2.174 2.127-.513 3.004 2.687-1.418L2.689 4.15l-.515-3.004L4.35-.981l-3.006-.435z"),
        );
        const segments = starSegments.map((segment) => {
            let data = segment.data;
            if (segment.key == "M" || segment.key == "L") {
                const [x, y] = segment.data;

                data = [x + ox, y + oy].map(roundPath);
            } else if (segment.key == "Z") {
                // pass
            } else {
                console.warn("Unhandled segment: " + segment);
            }

            return { ...segment, data };
        });
        const path = serialize(segments);

        star.renderState = {
            path,
            bezierPath: b.toSVG(),
            points,
            diffs,
        };
    }

    return stars;
}

export async function getStars() {
    const stars = (await getCollection("stars")).map((star) => star.data);

    const sortPoint = { x: -bgSize, y: -bgSize };
    stars.sort((a, b) => getDistSq(a, sortPoint) - getDistSq(b, sortPoint));

    return stars;
}
