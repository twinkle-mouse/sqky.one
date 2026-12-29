const radioInputCache = new Map<string, HTMLInputElement[]>();

export function inputSaveKey(input: HTMLInputElement) {
    return `input-${input.name}`;
}

export function saveInput(input: HTMLInputElement) {
    const key = inputSaveKey(input);

    switch (input.type) {
        case "number":
        case "color":
        case "date":
        case "search":
        case "text":
        case "time":
            if (input.value) {
                window.localStorage.setItem(key, input.value);
            } else {
                window.localStorage.removeItem(key);
            }
            break;
        case "checkbox":
            if (input.checked) {
                window.localStorage.setItem(key, "true");
            } else {
                window.localStorage.removeItem(key);
            }
            break;
        case "radio":
            if (input.checked) {
                window.localStorage.setItem(key, input.id);
            } else {
                if (radioInputCache.get(input.name) == undefined) {
                    radioInputCache.set(input.name, [...document.querySelectorAll<HTMLInputElement>(`input[name="${input.name}"]`)]);
                }

                if (radioInputCache.get(input.name)!.every((e) => !e.checked)) {
                    window.localStorage.removeItem(key);
                }
            }
            break;
        default:
            throw Error(`Unhandled input type ${input.type}`);
    }
}

export function selectSaveKey(select: HTMLSelectElement) {
    return `select-${select.name}`;
}

export function saveSelect(select: HTMLSelectElement) {
    const key = selectSaveKey(select);

    const selectedValues = [...(select.selectedOptions || [])].map((option) => option.value);
    if (selectedValues.length == 0 || (selectedValues.length == 1 && !selectedValues[0])) {
        window.localStorage.removeItem(key);
    } else {
        window.localStorage.setItem(key, JSON.stringify(selectedValues));
    }
}
