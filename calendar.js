// Read-only calendar and diary history, built from the saved myday-plan-YYYY-MM-DD entries
(() => {
    const el = id => document.getElementById(id);
    const now = new Date();
    let shown = new Date(now.getFullYear(), now.getMonth(), 1);
    const key = d => "myday-plan-" + d.toLocaleDateString("en-CA");
    const load = d => { try { return JSON.parse(localStorage.getItem(key(d))); } catch { return null; } };
    const names = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
    function cell(parent, tag, text) {
        const node = document.createElement(tag);
        node.textContent = text;
        parent.appendChild(node);
        return node;
    }
    function show(date) {
        const plan = load(date);
        el("calDetail").textContent = date.toDateString() + "\n" + (!plan ? "No saved plan." :
            [plan.notes, ...(plan.tasks || []).map(t => (t.completed ? "✓ " : "○ ") + t.title)]
                .filter(Boolean).join("\n"));
    }
    function render() {
        const y = shown.getFullYear(), m = shown.getMonth();
        el("calTitle").textContent = shown.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
        el("calGrid").replaceChildren();
        names.forEach(n => cell(el("calGrid"), "b", n));
        for (let i = 0; i < shown.getDay(); i++) cell(el("calGrid"), "span", "");
        for (let day = 1; day <= new Date(y, m + 1, 0).getDate(); day++) {
            const date = new Date(y, m, day);
            const button = cell(el("calGrid"), "button", day);
            if (load(date)) button.className = "saved";
            if (date.toDateString() === now.toDateString()) button.classList.add("now");
            button.onclick = () => show(date);
        }
    }
    el("tearMonth").textContent = now.toLocaleDateString("en-IN", { month: "long" });
    el("tearDay").textContent = now.getDate();
    names.forEach((n, i) => {
        const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() + i);
        const box = cell(el("weekStrip"), "div", n + " " + date.getDate());
        if (i === now.getDay()) box.className = "now";
    });
    el("calPrev").onclick = () => { shown.setMonth(shown.getMonth() - 1); render(); };
    el("calNext").onclick = () => { shown.setMonth(shown.getMonth() + 1); render(); };
    el("calToday").onclick = () => { shown = new Date(now.getFullYear(), now.getMonth(), 1); render(); show(now); };
    new MutationObserver(render).observe(el("weeklyChart"), { childList: true });
    render();
})();
