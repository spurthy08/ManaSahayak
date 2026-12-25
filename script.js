
// ==========================================
// MANASAHAYAK - COMPLETE JAVASCRIPT
// ==========================================

// HTML elements

const micButton = document.getElementById("micButton");
const micText = document.getElementById("micText");
const voiceStatus = document.getElementById("voiceStatus");
const userInput = document.getElementById("userInput");
const sendButton = document.getElementById("sendButton");
const chatBox = document.getElementById("chatBox");
const status = document.getElementById("status");
const audioPlayer = document.getElementById("audioPlayer");
const mainLanguage = document.getElementById("mainLanguage");

// Application variables

let selectedLanguage = mainLanguage?.value || "en-IN";
let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;
let isProcessing = false;
let startingRecording = false;
let recordingTimer = null;

// ==========================================
// 1. MULTILINGUAL SUPPORT
// ==========================================

const languages = {

    "auto": {
        speak: "Tap to speak",
        ready: "Speak naturally in your language",
        greeting: "I will try to detect your language automatically."
    },

    "en-IN": {
        speak: "Tap to speak",
        ready: "I'm ready to listen",
        greeting: "Hello! How can I help you?"
    },

    "te-IN": {
        speak: "మాట్లాడండి",
        ready: "నేను వినడానికి సిద్ధంగా ఉన్నాను",
        greeting: "నమస్తే! మీకు ఎలా సహాయం చేయగలను?"
    },

    "hi-IN": {
        speak: "बोलने के लिए दबाएँ",
        ready: "मैं सुनने के लिए तैयार हूँ",
        greeting: "नमस्ते! मैं आपकी कैसे मदद कर सकता हूँ?"
    },

    "ta-IN": {
        speak: "பேச அழுத்தவும்",
        ready: "நான் கேட்கத் தயாராக இருக்கிறேன்",
        greeting: "வணக்கம்! நான் உங்களுக்கு எப்படி உதவலாம்?"
    },

    "kn-IN": {
        speak: "ಮಾತನಾಡಲು ಒತ್ತಿರಿ",
        ready: "ನಾನು ಕೇಳಲು ಸಿದ್ಧನಿದ್ದೇನೆ",
        greeting: "ನಮಸ್ಕಾರ! ನಾನು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?"
    },

    "ml-IN": {
        speak: "സംസാരിക്കാൻ അമർത്തുക",
        ready: "ഞാൻ കേൾക്കാൻ തയ്യാറാണ്",
        greeting: "നമസ്കാരം! എങ്ങനെ സഹായിക്കാം?"
    },

    "mr-IN": {
        speak: "बोलण्यासाठी दाबा",
        ready: "मी ऐकण्यासाठी तयार आहे",
        greeting: "नमस्कार! मी तुम्हाला कशी मदत करू?"
    },

    "bn-IN": {
        speak: "কথা বলতে চাপ দিন",
        ready: "আমি শুনতে প্রস্তুত",
        greeting: "নমস্কার! আমি কীভাবে সাহায্য করতে পারি?"
    },

    "gu-IN": {
        speak: "બોલવા માટે દબાવો",
        ready: "હું સાંભળવા તૈયાર છું",
        greeting: "નમસ્તે! હું તમને કેવી રીતે મદદ કરી શકું?"
    },

    "pa-IN": {
        speak: "ਬੋਲਣ ਲਈ ਦਬਾਓ",
        ready: "ਮੈਂ ਸੁਣਨ ਲਈ ਤਿਆਰ ਹਾਂ",
        greeting: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ਤੁਹਾਡੀ ਕਿਵੇਂ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ?"
    },

    "od-IN": {
        speak: "କହିବା ପାଇଁ ଦବାନ୍ତୁ",
        ready: "ମୁଁ ଶୁଣିବାକୁ ପ୍ରସ୍ତୁତ",
        greeting: "ନମସ୍କାର! ମୁଁ କିପରି ସାହାଯ୍ୟ କରିପାରିବି?"
    }
};

function currentLanguage() {
    return languages[selectedLanguage] || languages["en-IN"];
}

function updateLanguage() {

    if (!isRecording && !isProcessing) {
        micText.textContent = currentLanguage().speak;
        voiceStatus.textContent = currentLanguage().ready;
    }
}

// Dropdown language selector

if (mainLanguage) {

    mainLanguage.addEventListener("change", () => {

        selectedLanguage = mainLanguage.value;

        updateLanguage();

        addMessage(
            currentLanguage().greeting,
            "ai"
        );
    });
}

// Compatibility with old language buttons

document.querySelectorAll(".language").forEach(button => {

    button.addEventListener("click", () => {

        document.querySelectorAll(".language")
            .forEach(btn => btn.classList.remove("active"));

        button.classList.add("active");

        selectedLanguage = button.dataset.lang || "en-IN";

        updateLanguage();

        addMessage(currentLanguage().greeting, "ai");
    });
});


// ==========================================
// 2. DISPLAY CHAT MESSAGES
// ==========================================

function addMessage(text, type) {

    const message = document.createElement("div");

    message.className = "message " + type;

    const name = document.createElement("strong");

    name.textContent =
        type === "user" ? "You" : "✨ ManaSahayak";

    const content = document.createElement("p");

    content.textContent = text;

    message.appendChild(name);
    message.appendChild(content);

    chatBox.appendChild(message);

    chatBox.scrollTop = chatBox.scrollHeight;
}


// ==========================================
// 3. CONNECT TO SARVAM AI BACKEND
// ==========================================

async function askSarvam(formData) {

    if (isProcessing) return;

    isProcessing = true;

    status.textContent = "✦ Thinking...";

    voiceStatus.textContent =
        "Sarvam AI is processing your question...";

    sendButton.disabled = true;
    micButton.disabled = true;

    if (mainLanguage) {
        mainLanguage.disabled = true;
    }

    audioPlayer.pause();

    try {

        const response = await fetch("ask", {
            method: "POST",
            body: formData
        });

        if (!response.headers.get("content-type")
            ?.includes("application/json")) {

            throw new Error(
                "Backend unavailable. Open the Colab website link."
            );
        }

        const data = await response.json();

        if (!response.ok || data.error) {

            throw new Error(
                data.error || "AI request failed."
            );
        }

        // Display transcribed voice question

        if (formData.has("audio") && data.question) {

            addMessage(data.question, "user");
        }

        // Display AI response

        addMessage(
            data.answer || "No answer received.",
            "ai"
        );

        // Play Sarvam-generated audio

        if (data.audio) {

            if (audioPlayer.src.startsWith("blob:")) {
                URL.revokeObjectURL(audioPlayer.src);
            }

            audioPlayer.src =
                "data:audio/wav;base64," + data.audio;

            audioPlayer.hidden = false;

            audioPlayer.play().catch(() => {
                // User can manually press play
            });

        } else {

            audioPlayer.removeAttribute("src");
            audioPlayer.load();
            audioPlayer.hidden = true;
        }

        voiceStatus.textContent =
            "Your answer is ready!";

    } catch (error) {

        console.error(error);

        addMessage(
            "Error: " + error.message,
            "ai"
        );

        voiceStatus.textContent =
            "Please check your connection and try again.";

    } finally {

        isProcessing = false;

        sendButton.disabled = false;
        micButton.disabled = false;

        if (mainLanguage) {
            mainLanguage.disabled = false;
        }

        status.textContent = "✦ Ready";

        micText.textContent =
            currentLanguage().speak;
    }
}


// ==========================================
// 4. SEND TEXT MESSAGES
// ==========================================

function sendMessage() {

    if (isProcessing || isRecording ||
        startingRecording) return;

    const question = userInput.value.trim();

    if (!question) return;

    addMessage(question, "user");

    userInput.value = "";

    const formData = new FormData();

    formData.append("text", question);

    formData.append(
        "language",
        selectedLanguage
    );

    askSarvam(formData);
}

sendButton.addEventListener(
    "click", sendMessage
);

userInput.addEventListener("keydown", event => {

    if (event.key === "Enter") {

        event.preventDefault();

        sendMessage();
    }
});


// ==========================================
// 5. INTERACTIVE FEATURE CARDS
// ==========================================

document.querySelectorAll(".feature").forEach(card => {

    card.addEventListener("click", () => {

        if (isProcessing || isRecording) return;

        userInput.value = card.dataset.prompt || "";

        userInput.focus();

        userInput.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    });
});


// ==========================================
// 6. MICROPHONE RECORDING
// ==========================================

micButton.addEventListener("click", async () => {

    if (isProcessing || startingRecording) return;

    // Stop recording

    if (isRecording) {

        if (mediaRecorder?.state === "recording") {
            mediaRecorder.stop();
        }

        return;
    }

    let stream = null;

    startingRecording = true;

    try {

        if (!navigator.mediaDevices?.getUserMedia) {

            throw new Error(
                "Microphone access is unavailable in this browser."
            );
        }

        audioPlayer.pause();

        stream = await navigator.mediaDevices.getUserMedia({
            audio: true
        });

        mediaRecorder = new MediaRecorder(stream);

        audioChunks = [];

        const recordingLanguage = selectedLanguage;

        mediaRecorder.ondataavailable = event => {

            if (event.data.size > 0) {
                audioChunks.push(event.data);
            }
        };

        mediaRecorder.onstop = async () => {

            clearTimeout(recordingTimer);

            isRecording = false;

            stream.getTracks().forEach(track => {
                track.stop();
            });

            micButton.classList.remove("recording");

            micButton.textContent = "🎙️";

            micText.textContent = "Recording complete";

            voiceStatus.textContent =
                "Sending your voice to Sarvam AI...";

            const recordedAudio = new Blob(
                audioChunks,
                {
                    type: mediaRecorder.mimeType
                }
            );

            if (!recordedAudio.size) {

                voiceStatus.textContent =
                    "No audio captured. Please try again.";

                status.textContent = "✦ Ready";
                sendButton.disabled = false;

                if (mainLanguage) {
                    mainLanguage.disabled = false;
                }

                return;
            }

            const formData = new FormData();

            const extension =
                recordedAudio.type.includes("mp4")
                    ? "mp4"
                    : recordedAudio.type.includes("ogg")
                    ? "ogg"
                    : "webm";

            formData.append(
                "audio",
                recordedAudio,
                "recording." + extension
            );

            formData.append(
                "language",
                recordingLanguage
            );

            await askSarvam(formData);
        };

        mediaRecorder.start();

        isRecording = true;

        sendButton.disabled = true;

        if (mainLanguage) {
            mainLanguage.disabled = true;
        }

        micButton.classList.add("recording");

        micButton.textContent = "⏹";

        micText.textContent = "Listening...";

        voiceStatus.textContent =
            "Speak now. Tap again to stop.";

        status.textContent = "● Recording";

        // Automatically stop before 30 seconds

        recordingTimer = setTimeout(() => {

            if (mediaRecorder.state === "recording") {
                mediaRecorder.stop();
            }

        }, 29000);

    } catch (error) {

        if (stream) {
            stream.getTracks().forEach(track => track.stop());
        }

        isRecording = false;

        sendButton.disabled = false;

        if (mainLanguage) {
            mainLanguage.disabled = false;
        }

        micButton.classList.remove("recording");
        micButton.textContent = "🎙️";

        status.textContent = "✦ Ready";

        voiceStatus.textContent =
            "Microphone unavailable. Check browser permissions.";

        console.error(error);

    } finally {

        startingRecording = false;
    }
});


// ==========================================
// 7. EASY ACCESS MODE (OPTIONAL)
// ==========================================

const easyModeButton =
    document.getElementById("easyModeButton");

if (easyModeButton) {

    let easyMode = false;

    try {

        easyMode =
            localStorage.getItem("easyMode") === "true";

    } catch (error) {}

    function updateEasyMode() {

        document.body.classList.toggle(
            "easy-mode",
            easyMode
        );

        easyModeButton.textContent =
            easyMode ? "Disable" : "Enable";

        easyModeButton.setAttribute(
            "aria-pressed",
            String(easyMode)
        );

        try {

            localStorage.setItem(
                "easyMode",
                String(easyMode)
            );

        } catch (error) {}
    }

    easyModeButton.addEventListener("click", () => {

        easyMode = !easyMode;

        updateEasyMode();
    });

    updateEasyMode();
}


// ==========================================
// 8. INITIALIZE WEBSITE
// ==========================================

updateLanguage();

console.log("ManaSahayak initialized successfully!");
console.log("Selected language:", selectedLanguage);
