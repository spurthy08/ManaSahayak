
import os
import json
import re
import base64
import tempfile
import subprocess
import time

from datetime import datetime
from zoneinfo import ZoneInfo
from collections import defaultdict, deque
from threading import Lock

from flask import Flask, request, jsonify, send_from_directory
from sarvamai import SarvamAI
from sarvamai.play import save


# =====================================
# APPLICATION CONFIGURATION
# =====================================

app = Flask(__name__, static_folder=None)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

app.config["MAX_CONTENT_LENGTH"] = 10 * 1024 * 1024

API_KEY = os.environ.get("SARVAM_API_KEY")

if not API_KEY:
    raise RuntimeError("SARVAM_API_KEY is missing.")

client = SarvamAI(api_subscription_key=API_KEY)


# =====================================
# MULTILINGUAL SUPPORT
# =====================================

SUPPORTED_LANGUAGES = {
    "en-IN": "English",
    "te-IN": "Telugu",
    "hi-IN": "Hindi",
    "ta-IN": "Tamil",
    "kn-IN": "Kannada",
    "ml-IN": "Malayalam",
    "mr-IN": "Marathi",
    "bn-IN": "Bengali",
    "gu-IN": "Gujarati",
    "pa-IN": "Punjabi",
    "od-IN": "Odia"
}


def ask_ai(system_prompt, text):

    response = client.chat.completions_v2(
        model="sarvam-105b-conversations",
        messages=[
            {
                "role": "system",
                "content": system_prompt
            },
            {
                "role": "user",
                "content": text
            }
        ]
    )

    return response.choices[0].message.content.strip()


def resolve_language(selected, text="", detected=None):

    if selected in SUPPORTED_LANGUAGES:
        return selected

    if detected == "or-IN":
        detected = "od-IN"

    if detected in SUPPORTED_LANGUAGES:
        return detected

    if text.strip():

        code = ask_ai(
            "Detect the predominant language. "
            "Return only one language code from: "
            + ", ".join(SUPPORTED_LANGUAGES)
            + ". If unsupported, return en-IN.",
            text
        )

        code = code.strip().strip("`").strip()

        if code in SUPPORTED_LANGUAGES:
            return code

    return "en-IN"


# =====================================
# BASIC API USAGE PROTECTION
# =====================================

request_history = defaultdict(deque)
rate_lock = Lock()

API_ENDPOINTS = {
    "/ask",
    "/myday-generate",
    "/myday-transcribe",
    "/myday-speak"
}

@app.before_request
def limit_requests():

    if request.path not in API_ENDPOINTS:
        return

    if request.method != "POST":
        return

    ip = request.remote_addr or "unknown"
    now = time.monotonic()

    with rate_lock:

        for key in list(request_history):

            history = request_history[key]

            while history and now - history[0] >= 60:
                history.popleft()

            if not history:
                del request_history[key]

        history = request_history[ip]

        if len(history) >= 8:

            return jsonify({
                "error": "Too many requests. Wait one minute."
            }), 429

        history.append(now)


# =====================================
# FRONTEND FILES
# =====================================

@app.route("/")
def home():

    return send_from_directory(
        BASE_DIR, "index.html"
    )


@app.route("/<filename>")
def frontend(filename):

    allowed_files = {
        "index.html",
        "style.css",
        "script.js",
        "myday.html",
        "myday.css",
        "myday.js",
        "calendar.js"
    }

    if filename not in allowed_files:

        return jsonify({
            "error": "File not found."
        }), 404

    return send_from_directory(
        BASE_DIR, filename
    )


@app.route("/health")
def health():

    return jsonify({"status": "healthy"})


# =====================================
# SPEECH RECOGNITION
# =====================================

def transcribe_audio(uploaded_audio):

    with tempfile.TemporaryDirectory() as folder:

        source = os.path.join(folder, "input.audio")
        target = os.path.join(folder, "input.wav")

        uploaded_audio.save(source)

        subprocess.run(
            [
                "ffmpeg", "-y",
                "-i", source,
                "-t", "30",
                "-vn",
                "-ac", "1",
                "-ar", "16000",
                target
            ],
            check=True,
            capture_output=True,
            timeout=30
        )

        with open(target, "rb") as audio:

            result = client.speech_to_text.transcribe(
                file=audio,
                model="saaras:v4",
                mode="transcribe",
                language_code="unknown"
            )

        return (
            result.transcript,
            getattr(result, "language_code", None)
        )


# =====================================
# TEXT TO SPEECH
# =====================================

def generate_speech(text, language):

    speech = client.text_to_speech.convert(
        text=text,
        model="bulbul:v4-flash",
        language_code=language,
        speaker="simran_en_customer"
    )

    with tempfile.TemporaryDirectory() as folder:

        path = os.path.join(folder, "reply.wav")

        save(speech, path)

        with open(path, "rb") as audio:

            return base64.b64encode(
                audio.read()
            ).decode("utf-8")


# =====================================
# MAIN AI VOICE ASSISTANT
# =====================================

@app.route("/ask", methods=["POST"])
def ask():

    try:

        question = request.form.get(
            "text", ""
        ).strip()

        language = request.form.get(
            "language", "en-IN"
        )

        detected = None

        if "audio" in request.files:

            question, detected = transcribe_audio(
                request.files["audio"]
            )

        if not question:

            return jsonify({
                "error": "Please ask a question."
            }), 400

        if len(question) > 5000:

            return jsonify({
                "error": "Your question is too long."
            }), 400

        language = resolve_language(
            language, question, detected
        )

        language_name = SUPPORTED_LANGUAGES[language]

        answer = ask_ai(
            "You are ManaSahayak, a friendly Indian "
            "AI companion. "
            f"Always answer in {language_name}. "
            "Use the native script. "
            "Give accurate, simple answers under 60 words. "
            "Avoid markdown and emojis.",
            question
        )

        audio_data = None

        try:

            audio_data = generate_speech(
                answer, language
            )

        except Exception as error:

            print("Speech error:", type(error).__name__)

        return jsonify({
            "question": question,
            "answer": answer,
            "audio": audio_data,
            "language": language
        })

    except Exception as error:

        print("Assistant error:", type(error).__name__)

        return jsonify({
            "error": "AI request failed. Please try again."
        }), 500


# =====================================
# MYDAY AI SMART PLANNER
# =====================================

@app.route("/myday-generate", methods=["POST"])
def generate_myday():

    try:

        text = request.form.get(
            "text", ""
        ).strip()

        language = request.form.get(
            "language", "en-IN"
        )

        detected = None

        if "audio" in request.files:

            transcript, detected = transcribe_audio(
                request.files["audio"]
            )

            text = (text + "\n" + transcript).strip()

        if not text:

            return jsonify({
                "error": "Please tell me about your day."
            }), 400

        if len(text) > 25000:

            return jsonify({
                "error": "Your plan is too long."
            }), 400

        language = resolve_language(
            language, text, detected
        )

        language_name = SUPPORTED_LANGUAGES[language]

        now = datetime.now(
            ZoneInfo("Asia/Kolkata")
        ).strftime("%Y-%m-%d %H:%M")

        prompt = f"""
You are MyDay AI, an intelligent daily planner.

Current date and time: {now} IST.

Analyze the user's thoughts and generate a practical
daily schedule, tasks, diary notes and advice.

If an existing plan and requested changes are supplied,
update that plan rather than creating an unrelated plan.

Rules:
- Preserve fixed appointments and deadlines.
- Suggest realistic times for flexible tasks.
- Do not schedule flexible tasks in the past.
- Avoid overlapping activities.
- Include breaks when appropriate.
- Preserve completed tasks when rescheduling.
- Do not invent completed activities.
- Preserve unchanged diary notes when rescheduling.
- Write descriptive content in {language_name}.
- Keep times in HH:MM AM/PM format.
- Keep priority values as High, Medium or Low.
- Keep type values as Fixed or Suggested.
- Keep spoken briefing short.
- Return only valid JSON without markdown.

Use this exact JSON structure:

{{
    "schedule": [
        {{
            "time": "4:00 PM",
            "activity": "Practice Python",
            "type": "Suggested"
        }}
    ],
    "tasks": [
        {{
            "title": "Complete assignment",
            "priority": "High",
            "completed": false
        }}
    ],
    "notes": "Organized diary notes",
    "tip": "Personalized productivity suggestion",
    "briefing": "Short spoken summary"
}}
"""

        raw = ask_ai(prompt, text)

        raw = re.sub(
            r"^```(?:json)?\s*|\s*```$",
            "",
            raw.strip()
        )

        plan = json.loads(raw)

        if not isinstance(plan, dict):
            raise ValueError("Invalid plan")

        if not isinstance(plan.get("schedule"), list):
            raise ValueError("Invalid schedule")

        if not isinstance(plan.get("tasks"), list):
            raise ValueError("Invalid tasks")

        plan["transcript"] = text
        plan["language"] = language
        plan["audio"] = None

        try:

            if plan.get("briefing"):

                plan["audio"] = generate_speech(
                    plan["briefing"], language
                )

        except Exception as error:

            print("Briefing error:", type(error).__name__)

        return jsonify(plan)

    except Exception as error:

        print("Planner error:", type(error).__name__)

        return jsonify({
            "error": "Unable to generate plan. Try again."
        }), 500


# =====================================
# VOICE RESCHEDULING
# =====================================

@app.route("/myday-transcribe", methods=["POST"])
def myday_transcribe():

    try:

        if "audio" not in request.files:

            return jsonify({
                "error": "No audio received."
            }), 400

        transcript, detected = transcribe_audio(
            request.files["audio"]
        )

        return jsonify({
            "transcript": transcript,
            "language": detected
        })

    except Exception as error:

        print("Transcription error:", type(error).__name__)

        return jsonify({
            "error": "Voice recognition failed."
        }), 500


# =====================================
# SPOKEN DAILY BRIEFING
# =====================================

@app.route("/myday-speak", methods=["POST"])
def myday_speak():

    try:

        text = request.form.get(
            "text", ""
        ).strip()

        language = request.form.get(
            "language", "en-IN"
        )

        if not text:

            return jsonify({
                "error": "No briefing available."
            }), 400

        if len(text) > 1500:

            return jsonify({
                "error": "Briefing is too long."
            }), 400

        language = resolve_language(
            language, text
        )

        audio = generate_speech(
            text, language
        )

        return jsonify({
            "audio": audio,
            "language": language
        })

    except Exception as error:

        print("Speech error:", type(error).__name__)

        return jsonify({
            "error": "Unable to generate briefing."
        }), 500


# =====================================
# ERROR HANDLING
# =====================================

@app.errorhandler(413)
def too_large(error):

    return jsonify({
        "error": "Audio file is too large."
    }), 413


# =====================================
# START APPLICATION
# =====================================

if __name__ == "__main__":

    port = int(os.environ.get("PORT", 10000))

    app.run(
        host="0.0.0.0",
        port=port,
        debug=False
    )
