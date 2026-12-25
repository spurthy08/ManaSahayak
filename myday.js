
const $ = id => document.getElementById(id);

const today = new Date();

$("todayDate").textContent =
    today.toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
    });

const dateKey = today.toLocaleDateString("en-CA");
const storageKey = "myday-plan-" + dateKey;
const historyToday = dateKey;

let plan = null;
let recorder;
let chunks = [];
let recordedAudio = null;
let recording = false;
let processing = false;
let recordingTimer;

// Microphone recording

$("dayMic").addEventListener("click", async () => {

    if (processing) return;

    if (recording) {
        recorder.stop();
        return;
    }

    try {

        const stream =
            await navigator.mediaDevices.getUserMedia({
                audio: true
            });

        recorder = new MediaRecorder(stream);

        chunks = [];
        recordedAudio = null;

        recorder.ondataavailable = event => {
            if (event.data.size > 0) {
                chunks.push(event.data);
            }
        };

        recorder.onstop = () => {

            clearTimeout(recordingTimer);

            recordedAudio = new Blob(chunks, {
                type: recorder.mimeType
            });

            stream.getTracks().forEach(
                track => track.stop()
            );

            recording = false;

            $("dayMic").textContent = "🎙️";
            $("dayMic").classList.remove("recording");

            $("recordStatus").textContent =
                "Voice captured! Generate your day.";

            $("generateButton").disabled = false;
        };

        recorder.start();
        recording = true;

        $("dayMic").textContent = "⏹";
        $("dayMic").classList.add("recording");

        $("recordStatus").textContent =
            "Listening... Tap again to stop.";

        $("generateButton").disabled = true;

        // Sarvam accepts short recordings
        recordingTimer = setTimeout(() => {
            if (recorder.state === "recording") {
                recorder.stop();
            }
        }, 29000);

    } catch (error) {

        $("recordStatus").textContent =
            "Microphone unavailable. You can type instead.";
    }
});

// Generate AI plan

$("generateButton").addEventListener("click", async () => {

    if (processing || recording) return;

    const text = $("dayInput").value.trim();

    if (!text && !recordedAudio) {
        alert("Please speak or type your plans.");
        return;
    }

    const formData = new FormData();

    formData.append("text", text);

    formData.append(
        "language",
        $("dayLanguage").value
    );

    if (recordedAudio) {
        formData.append(
            "audio",
            recordedAudio,
            "recording.webm"
        );
    }

    processing = true;

    $("generateButton").disabled = true;
    $("dayMic").disabled = true;

    $("generateButton").textContent =
        "✨ Organizing your day...";

    try {

        const response = await fetch(
            "myday-generate",
            {
                method: "POST",
                body: formData
            }
        );

        const data = await response.json();

        if (!response.ok || data.error) {
            throw new Error(
                data.error || "Request failed"
            );
        }

        plan = data;

        recordedAudio = null;

        $("dayInput").value = data.transcript || text;

        renderPlan();
        savePlan();

        if (data.audio) {

            $("dayAudio").src =
                "data:audio/wav;base64," + data.audio;

        } else {

            $("dayAudio").removeAttribute("src");
            $("dayAudio").load();
        }

        $("recordStatus").textContent =
            "Your personalized day is ready!";

        $("schedule").scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

    } catch (error) {

        $("recordStatus").textContent =
            "Error: " + error.message;

    } finally {

        processing = false;

        $("generateButton").disabled = false;
        $("dayMic").disabled = false;

        $("generateButton").textContent =
            "✨ Generate My Day";
    }
});

// Display schedule and tasks

function renderPlan() {

    if (!plan) return;

    $("schedule").replaceChildren();
    $("taskList").replaceChildren();

    const schedule = Array.isArray(plan.schedule)
        ? plan.schedule : [];

    const tasks = Array.isArray(plan.tasks)
        ? plan.tasks : [];

    schedule.forEach(item => {

        const row = document.createElement("div");

        row.className = "schedule-item";

        const time = document.createElement("div");

        time.className = "schedule-time";
        time.textContent = item.time;

        const activity = document.createElement("div");

        activity.textContent =
            item.activity + " · " + (item.type || "");

        row.append(time, activity);

        $("schedule").appendChild(row);
    });

    tasks.forEach(task => {

        const row = document.createElement("label");

        row.className = "task-item";
        row.dataset.priority = task.priority;

        const checkbox =
            document.createElement("input");

        checkbox.type = "checkbox";
        checkbox.checked = task.completed === true;

        const title = document.createElement("span");

        title.textContent =
            task.title + " · " + task.priority;

        row.classList.toggle(
            "done", checkbox.checked
        );

        checkbox.addEventListener("change", () => {

            task.completed = checkbox.checked;

            row.classList.toggle(
                "done", checkbox.checked
            );

            updateProgress();
            savePlan();
        });

        row.append(checkbox, title);

        $("taskList").appendChild(row);
    });

    $("diaryNotes").textContent =
        plan.notes || "No diary notes.";

    $("aiTip").textContent =
        plan.tip || "Take your day one step at a time.";

    updateProgress();
}

// Track task completion

function updateProgress() {

    const tasks = Array.isArray(plan.tasks)
        ? plan.tasks : [];

    const total = tasks.length;

    const completed = tasks.filter(
        task => task.completed === true
    ).length;

    const percentage = total
        ? Math.round(completed / total * 100)
        : 0;

    $("totalTasks").textContent = total;
    $("completedTasks").textContent = completed;
    $("pendingTasks").textContent = total - completed;

    $("progressBar").style.width =
        percentage + "%";

    $("progressText").textContent =
        percentage + "% completed";
}

// Save today's plan in browser storage

function savePlan() {

    try {

        const { audio, ...savedPlan } = plan;

        localStorage.setItem(
            storageKey,
            JSON.stringify(savedPlan)
        );

    } catch (error) {

        console.warn("Unable to save plan", error);
    }
}

// Restore today's saved plan

try {

    const saved = localStorage.getItem(storageKey);

    if (saved) {

        plan = JSON.parse(saved);

        $("dayInput").value = plan.transcript || "";

        renderPlan();
    }

} catch (error) {

    console.warn("Unable to restore plan", error);
}

// Smart Rescheduling

$("rescheduleButton").addEventListener("click", async () => {

    if (processing || recording) return;

    if (!plan) {
        alert("Generate your daily plan first!");
        return;
    }

    const changes = $("rescheduleInput").value.trim();

    if (!changes) {
        alert("Tell me what changed in your day.");
        return;
    }

    const { audio, ...currentPlan } = plan;

    const prompt = `
Update this existing daily plan:

${JSON.stringify(currentPlan)}

Requested changes:
${changes}

Rules:
- Apply the requested changes.
- Preserve completed tasks and their completion status.
- Keep unchanged appointments and deadlines.
- Avoid overlapping activities.
- Reschedule only when necessary.
- Preserve existing diary notes.
- Return the updated daily plan.
`;

    const formData = new FormData();

    formData.append("text", prompt);

    formData.append(
        "language",
        $("dayLanguage").value
    );

    processing = true;

    $("rescheduleButton").disabled = true;
    $("generateButton").disabled = true;
    $("dayMic").disabled = true;

    $("rescheduleStatus").textContent =
        "AI is reorganizing your day...";

    try {

        const response = await fetch(
            "myday-generate",
            {
                method: "POST",
                body: formData
            }
        );

        const data = await response.json();

        if (!response.ok || data.error) {
            throw new Error(
                data.error || "Rescheduling failed"
            );
        }

        if (!Array.isArray(data.schedule) ||
            !Array.isArray(data.tasks)) {
            throw new Error("Invalid schedule");
        }

        if (!confirm("Apply the AI-generated schedule changes?")) {
            $("rescheduleStatus").textContent =
                "Changes cancelled.";
            return;
        }

        // Preserve completed tasks with matching titles

        const completedTasks = new Set(
            (currentPlan.tasks || [])
                .filter(task => task.completed)
                .map(task => task.title.trim().toLowerCase())
        );

        data.tasks.forEach(task => {
            task.completed = completedTasks.has(
                task.title.trim().toLowerCase()
            );
        });

        data.transcript = currentPlan.transcript;

        plan = data;

        renderPlan();
        savePlan();

        if (data.audio) {
            $("dayAudio").src =
                "data:audio/wav;base64," + data.audio;
        } else {
            $("dayAudio").removeAttribute("src");
            $("dayAudio").load();
        }

        $("rescheduleStatus").textContent =
            "Your schedule has been updated successfully!";

        $("rescheduleInput").value = "";

    } catch (error) {

        $("rescheduleStatus").textContent =
            "Error: " + error.message;

    } finally {

        processing = false;

        $("rescheduleButton").disabled = false;
        $("generateButton").disabled = false;
        $("dayMic").disabled = false;
    }
});

// =====================================
// MYDAY AI - FINAL PRODUCTIVITY UPGRADE
// =====================================

function toolStatus(message) {
    $("toolsStatus").textContent = message;
}

function requirePlan() {
    if (!plan) {
        toolStatus("Generate your daily plan first.");
        return false;
    }
    return true;
}

function downloadFile(content, filename, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function refreshDashboard() {
    renderPlan();
    savePlan();
    renderWeeklyChart();

    if ($("taskManager").childElementCount) {
        renderTaskManager();
    }
}


// =====================================
// 1. ADD MANUAL TASKS
// =====================================

$("addTaskButton").addEventListener("click", () => {

    const title = $("manualTask").value.trim();
    const time = $("manualTime").value;
    const priority = $("manualPriority").value;

    if (!title) {
        alert("Enter a task first.");
        return;
    }

    if (!plan) {
        plan = {
            schedule: [],
            tasks: [],
            notes: "",
            tip: "",
            transcript: ""
        };
    }

    plan.tasks = plan.tasks || [];
    plan.schedule = plan.schedule || [];

    plan.tasks.push({
        title: title,
        priority: priority,
        completed: false
    });

    if (time) {
        plan.schedule.push({
            time: time,
            activity: title,
            type: "Manual"
        });
    }

    $("manualTask").value = "";
    $("manualTime").value = "";

    refreshDashboard();

    toolStatus("New task added successfully!");
});


// =====================================
// 2. EDIT AND DELETE TASKS
// =====================================

function renderTaskManager() {

    $("taskManager").replaceChildren();

    if (!plan || !plan.tasks) return;

    plan.tasks.forEach((task, index) => {

        const row = document.createElement("div");
        row.className = "manager-row";

        const title = document.createElement("p");
        title.textContent = task.title;

        const edit = document.createElement("button");
        edit.textContent = "Edit";

        edit.onclick = () => {

            const oldTitle = task.title;

            const newTitle = prompt(
                "Edit your task:",
                oldTitle
            );

            if (!newTitle || !newTitle.trim()) return;

            task.title = newTitle.trim();

            (plan.schedule || []).forEach(item => {
                if (item.activity === oldTitle) {
                    item.activity = task.title;
                }
            });

            refreshDashboard();
        };

        const remove = document.createElement("button");

        remove.textContent = "Delete";
        remove.className = "delete-task";

        remove.onclick = () => {

            if (!confirm("Delete this task?")) return;

            plan.tasks.splice(index, 1);

            plan.schedule = (plan.schedule || [])
                .filter(item =>
                    item.activity !== task.title
                );

            refreshDashboard();
        };

        row.append(title, edit, remove);
        $("taskManager").appendChild(row);
    });
}

$("manageTasks").addEventListener("click", () => {
    if (!requirePlan()) return;
    renderTaskManager();
});


// =====================================
// 3. DOWNLOAD DIARY
// =====================================

$("downloadDiary").addEventListener("click", () => {

    if (!requirePlan()) return;

    let text = "MYDAY AI - PERSONAL DIARY\n";
    text += "Date: " + historyToday + "\n\n";

    text += "SMART NOTES\n";
    text += (plan.notes || "") + "\n\n";

    text += "DAILY SCHEDULE\n";

    (plan.schedule || []).forEach(item => {
        text += item.time + " - " +
            item.activity + "\n";
    });

    text += "\nTASK CHECKLIST\n";

    (plan.tasks || []).forEach(task => {

        text += (task.completed ? "[x] " : "[ ] ") +
            task.title + " - " +
            task.priority + "\n";
    });

    text += "\nAI SUGGESTION\n";
    text += plan.tip || "";

    downloadFile(
        text,
        "MyDay-" + historyToday + ".txt",
        "text/plain;charset=utf-8"
    );

    toolStatus("Diary downloaded!");
});


// =====================================
// 4. CALENDAR EXPORT
// =====================================

function parseTaskTime(value) {

    const match = String(value).trim().match(
        /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i
    );

    if (!match) return null;

    let hours = Number(match[1]);
    const minutes = Number(match[2]);
    const period = match[3]?.toUpperCase();

    if (minutes > 59) return null;

    if (period) {
        if (hours < 1 || hours > 12) return null;
        hours %= 12;
        if (period === "PM") hours += 12;
    } else if (hours > 23) {
        return null;
    }

    return { hours, minutes };
}

function calendarEscape(value) {
    return String(value)
        .replace(/\\/g, "\\\\")
        .replace(/\r?\n/g, "\\n")
        .replace(/,/g, "\\,")
        .replace(/;/g, "\\;");
}

function calendarDate(date) {
    return date.toISOString()
        .replace(/[-:]/g, "")
        .replace(/\.\d{3}/, "");
}

$("calendarExport").addEventListener("click", () => {

    if (!requirePlan()) return;

    let calendar = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//MyDay AI//Daily Planner//EN",
        "CALSCALE:GREGORIAN"
    ];

    let exported = 0;
    let skipped = 0;

    (plan.schedule || []).forEach((item, index) => {

        const time = parseTaskTime(item.time);

        if (!time) {
            skipped++;
            return;
        }

        const start = new Date(
            historyToday + "T00:00:00+05:30"
        );

        start.setTime(
            start.getTime() +
            (time.hours * 60 + time.minutes) * 60000
        );

        // Default event duration: 30 minutes
        const end = new Date(
            start.getTime() + 30 * 60000
        );

        calendar.push(
            "BEGIN:VEVENT",
            "UID:" + Date.now() + "-" + index + "@myday",
            "DTSTAMP:" + calendarDate(new Date()),
            "DTSTART:" + calendarDate(start),
            "DTEND:" + calendarDate(end),
            "SUMMARY:" + calendarEscape(item.activity),
            "END:VEVENT"
        );

        exported++;
    });

    calendar.push("END:VCALENDAR");

    if (!exported) {
        toolStatus("No valid scheduled times to export.");
        return;
    }

    downloadFile(
        calendar.join("\r\n") + "\r\n",
        "MyDay-Schedule.ics",
        "text/calendar;charset=utf-8"
    );

    toolStatus(
        exported + " calendar events exported. " +
        skipped + " skipped. Import the file into your calendar."
    );
});


// =====================================
// 5. MORNING BRIEFING
// =====================================

async function speakWithSarvam(text) {

    const formData = new FormData();

    formData.append("text", text);
    formData.append("language", $("dayLanguage").value);

    const response = await fetch("myday-speak", {
        method: "POST",
        body: formData
    });

    const data = await response.json();

    if (!response.ok || data.error) {
        throw new Error(data.error || "Speech failed");
    }

    $("dayAudio").src =
        "data:audio/wav;base64," + data.audio;

    $("dayAudio").scrollIntoView({
        behavior: "smooth"
    });

    $("dayAudio").play().catch(() => {});
}

$("morningBriefing").addEventListener("click", async () => {

    if (!requirePlan()) return;

    $("morningBriefing").disabled = true;

    try {

        toolStatus("Preparing your spoken briefing...");

        const briefing = (plan.schedule || [])
            .map(item => item.time + ". " + item.activity)
            .join(". ");

        await speakWithSarvam(
            briefing || "You have no scheduled tasks."
        );

        toolStatus("Your daily briefing is ready.");

    } catch (error) {
        toolStatus(error.message);
    } finally {
        $("morningBriefing").disabled = false;
    }
});


// =====================================
// 6. EVENING REFLECTION
// =====================================

$("eveningReflection").addEventListener("click", () => {

    if (!requirePlan()) return;

    const tasks = plan.tasks || [];

    const completed = tasks.filter(
        task => task.completed
    );

    const pending = tasks.filter(
        task => !task.completed
    );

    const percent = tasks.length
        ? Math.round(completed.length / tasks.length * 100)
        : 0;

    let reflection = "Your Daily Reflection\n\n";

    reflection += "Completed: " + completed.length + "\n";
    reflection += "Pending: " + pending.length + "\n";
    reflection += "Completion: " + percent + "%\n\n";

    reflection += "Today's achievements:\n";

    reflection += completed.length
        ? completed.map(t => "✓ " + t.title).join("\n")
        : "No tasks marked completed yet.";

    reflection += "\n\nRemaining tasks:\n";

    reflection += pending.length
        ? pending.map(t => "• " + t.title).join("\n")
        : "All tasks completed!";

    reflection += "\n\nTake some rest and plan tomorrow.";

    $("reflectionResult").textContent = reflection;

    $("reflectionResult").scrollIntoView({
        behavior: "smooth"
    });

    plan.reflection = reflection;
    savePlan();
});


// =====================================
// 7. WEEKLY PRODUCTIVITY
// =====================================

function renderWeeklyChart() {

    $("weeklyChart").replaceChildren();

    let totalTasks = 0;
    let completedTasks = 0;

    for (let i = 6; i >= 0; i--) {

        const date = new Date();
        date.setDate(date.getDate() - i);

        const key =
            date.getFullYear() + "-" +
            String(date.getMonth() + 1).padStart(2, "0") +
            "-" +
            String(date.getDate()).padStart(2, "0");

        let saved = null;

        try {
            saved = JSON.parse(
                localStorage.getItem("myday-plan-" + key)
            );
        } catch (error) {}

        const tasks = saved?.tasks || [];

        const completed = tasks.filter(
            task => task.completed
        ).length;

        totalTasks += tasks.length;
        completedTasks += completed;

        const percent = tasks.length
            ? Math.round(completed / tasks.length * 100)
            : 0;

        const column = document.createElement("div");
        column.className = "chart-column";

        const number = document.createElement("p");
        number.textContent = saved ? percent + "%" : "—";

        const bar = document.createElement("div");
        bar.className = "chart-bar";
        bar.style.height =
            Math.max(4, percent * 1.4) + "px";

        const label = document.createElement("p");

        label.textContent = date.toLocaleDateString(
            "en-IN", { weekday: "short" }
        );

        column.append(number, bar, label);
        $("weeklyChart").appendChild(column);
    }

    $("weeklySummary").textContent =
        "Last 7 days: " + completedTasks +
        " of " + totalTasks + " tasks completed.";
}

// Update weekly chart whenever tasks are saved

const previousSavePlan = savePlan;

savePlan = function () {
    previousSavePlan();
    renderWeeklyChart();
};

renderWeeklyChart();


// =====================================
// 8. TASK REMINDERS
// =====================================

let reminderInterval = null;
const notifiedTasks = new Set();

$("enableReminders").addEventListener("click", async () => {

    if (reminderInterval) {

        clearInterval(reminderInterval);
        reminderInterval = null;

        toolStatus("Reminders disabled.");
        return;
    }

    if (!("Notification" in window)) {
        toolStatus("Browser notifications are unavailable.");
        return;
    }

    const permission =
        await Notification.requestPermission();

    if (permission !== "granted") {
        toolStatus("Notification permission was not granted.");
        return;
    }

    function checkReminders() {

        if (!plan) return;

        const now = Date.now();

        (plan.schedule || []).forEach(item => {

            const time = parseTaskTime(item.time);
            if (!time) return;

            const task = (plan.tasks || []).find(
                t => t.title === item.activity
            );

            if (task?.completed) return;

            const scheduled = new Date(
                historyToday + "T00:00:00+05:30"
            ).getTime() +
                (time.hours * 60 + time.minutes) * 60000;

            const remaining = scheduled - now;

            const key = historyToday +
                item.time + item.activity;

            if (
                remaining >= 0 &&
                remaining <= 5 * 60000 &&
                !notifiedTasks.has(key)
            ) {

                try {

                    new Notification("MyDay AI Reminder", {
                        body: "Upcoming: " + item.activity
                    });

                    notifiedTasks.add(key);

                } catch (error) {
                    toolStatus(
                        "Upcoming task: " + item.activity
                    );
                }
            }
        });
    }

    reminderInterval = setInterval(
        checkReminders, 30000
    );

    checkReminders();

    toolStatus(
        "Reminders enabled while this page remains open."
    );
});


// =====================================
// 9. VOICE RESCHEDULING
// =====================================

let changeRecorder = null;
let changeStream = null;
let changeTimer = null;

$("voiceReschedule").addEventListener("click", async () => {

    if (!requirePlan()) return;

    if (changeRecorder?.state === "recording") {
        changeRecorder.stop();
        return;
    }

    if (processing || recording) return;

    try {

        changeStream =
            await navigator.mediaDevices.getUserMedia({
                audio: true
            });

        changeRecorder = new MediaRecorder(changeStream);

        const parts = [];

        changeRecorder.ondataavailable = event => {
            if (event.data.size) parts.push(event.data);
        };

        changeRecorder.onstop = async () => {

            $("voiceReschedule").classList.remove("recording");

            clearTimeout(changeTimer);

            changeStream.getTracks().forEach(
                track => track.stop()
            );

            $("voiceReschedule").disabled = true;

            try {

                toolStatus("Understanding your changes...");

                const formData = new FormData();

                formData.append(
                    "audio",
                    new Blob(parts, {
                        type: changeRecorder.mimeType
                    }),
                    "changes.webm"
                );

                const response = await fetch(
                    "myday-transcribe",
                    {
                        method: "POST",
                        body: formData
                    }
                );

                const data = await response.json();

                if (!response.ok || data.error) {
                    throw new Error(
                        data.error || "Transcription failed"
                    );
                }

                $("rescheduleInput").value =
                    data.transcript;

                $("rescheduleInput").scrollIntoView({
                    behavior: "smooth"
                });

                toolStatus(
                    "Voice captured. Review your changes and press Reschedule."
                );

            } catch (error) {
                toolStatus(error.message);
            } finally {
                $("voiceReschedule").disabled = false;
            }
        };

        changeRecorder.start();
        $("voiceReschedule").classList.add("recording");

        toolStatus(
            "Listening to changes. Tap Voice Reschedule again to stop."
        );

        changeTimer = setTimeout(() => {

            if (changeRecorder.state === "recording") {
                changeRecorder.stop();
            }

        }, 29000);

    } catch (error) {
        toolStatus("Microphone unavailable.");
    }
});


// =====================================
// 10. RESET TODAY
// =====================================

$("resetDay").addEventListener("click", () => {

    if (processing || recording) return;

    if (!confirm(
        "Delete today's saved plan and start again?"
    )) return;

    localStorage.removeItem(storageKey);

    window.location.reload();
});


