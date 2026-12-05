// ============================================
// BIOLAUNCH - CINEMATIC LAUNCH SYSTEM
// ============================================

const $ = id => document.getElementById(id);

let settings = {
    namaPerasmi: "",
    namaMajlis: "",
    media: null
};

let db;
let cameraStream = null;
let mediaURL = null;
let audioContext = null;
let running = false;
let sequenceID = 0;
let particles = [];
let particleMode = "cyan";

const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms));


// ============================================
// INDEXEDDB - LOCAL STORAGE
// ============================================

function openDatabase() {
    return new Promise((resolve, reject) => {

        const request = indexedDB.open("BIOLAUNCH_DB", 1);

        request.onupgradeneeded = event => {
            const database = event.target.result;

            if (!database.objectStoreNames.contains("settings")) {
                database.createObjectStore("settings");
            }
        };

        request.onsuccess = event => {
            db = event.target.result;
            resolve(db);
        };

        request.onerror = () => reject(request.error);

    });
}


function saveDatabase() {
    return new Promise((resolve, reject) => {

        const transaction = db.transaction(
            "settings",
            "readwrite"
        );

        transaction.objectStore("settings")
            .put(settings, "event");

        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);

    });
}


function loadDatabase() {
    return new Promise((resolve, reject) => {

        const transaction = db.transaction(
            "settings",
            "readonly"
        );

        const request = transaction
            .objectStore("settings")
            .get("event");

        request.onsuccess = () => {
            if (request.result) {
                settings = request.result;
            }

            resolve();
        };

        request.onerror = () => reject(request.error);

    });
}


// ============================================
// ADMIN SETTINGS
// ============================================

function updateSettings() {

    settings.namaPerasmi =
        $("namaPerasmi").value.trim();

    settings.namaMajlis =
        $("namaMajlis").value.trim();

}


function validateSettings() {

    updateSettings();

    if (!settings.namaPerasmi) {
        showStatus("Sila masukkan nama perasmi.", true);
        $("namaPerasmi").focus();
        return false;
    }

    if (!settings.namaMajlis) {
        showStatus("Sila masukkan nama majlis.", true);
        $("namaMajlis").focus();
        return false;
    }

    return true;

}


function showStatus(message, error = false) {

    $("adminStatus").textContent = message;

    $("adminStatus").style.color =
        error ? "#ff6666" : "#00ff88";

}


async function saveSettings() {

    if (!validateSettings()) return;

    try {

        await saveDatabase();

        showStatus("✓ Tetapan berjaya disimpan.");

    } catch (error) {

        showStatus(
            "Gagal menyimpan tetapan. Semak ruang storan.",
            true
        );

        console.error(error);

    }

}


// ============================================
// MEDIA UPLOAD
// ============================================

function renderMediaPreview() {

    const preview = $("mediaPreview");

    preview.innerHTML = "";

    $("finalVideo").pause();
    $("finalVideo").removeAttribute("src");
    $("finalVideo").load();
    $("finalImage").removeAttribute("src");

    if (mediaURL) {
        URL.revokeObjectURL(mediaURL);
        mediaURL = null;
    }

    if (!settings.media) {

        $("mediaStatus").textContent =
            "Tiada fail dipilih";

        return;

    }

    mediaURL = URL.createObjectURL(settings.media);

    let element;

    if (settings.media.type.startsWith("video/")) {

        element = document.createElement("video");

        element.controls = true;
        element.playsInline = true;
        element.preload = "metadata";

    } else {

        element = document.createElement("img");

    }

    element.src = mediaURL;

    preview.appendChild(element);

    $("mediaStatus").textContent =
        settings.media.name || "Media majlis";

}


$("mediaMajlis").addEventListener("change", event => {

    const file = event.target.files[0];

    if (!file) return;

    if (
        !file.type.startsWith("image/") &&
        !file.type.startsWith("video/")
    ) {

        showStatus("Format fail tidak disokong.", true);
        return;

    }

    settings.media = file;

    renderMediaPreview();

    showStatus(
        "Media dipilih. Klik SIMPAN TETAPAN."
    );

});


$("removeMediaBtn").addEventListener("click", () => {

    settings.media = null;

    $("mediaMajlis").value = "";

    renderMediaPreview();

    showStatus(
        "Media dibuang. Klik SIMPAN TETAPAN."
    );

});


// ============================================
// PHASE CONTROLLER
// ============================================

function showPhase(id) {

    document.querySelectorAll(".phase")
        .forEach(phase => {

            phase.classList.add("hidden");

        });

    $(id).classList.remove("hidden");

}


// ============================================
// FULLSCREEN
// ============================================

async function enterFullscreen() {

    try {

        const element = document.documentElement;

        if (!document.fullscreenElement) {

            if (element.requestFullscreen) {

                await element.requestFullscreen();

            } else if (element.webkitRequestFullscreen) {

                element.webkitRequestFullscreen();

            }

        }

    } catch (error) {

        console.log("Fullscreen tidak tersedia.");

    }

}


async function exitFullscreen() {

    try {

        if (document.fullscreenElement) {

            await document.exitFullscreen();

        } else if (
            document.webkitFullscreenElement &&
            document.webkitExitFullscreen
        ) {

            document.webkitExitFullscreen();

        }

    } catch (error) {

        console.log(error);

    }

}


// ============================================
// CAMERA
// ============================================

async function startCamera(currentID) {

    try {

        if (!navigator.mediaDevices?.getUserMedia) {

            throw new Error("Camera API unavailable");

        }

        stopCamera();

        const stream =
            await navigator.mediaDevices.getUserMedia({

                video: {

                    facingMode: "user",

                    width: { ideal: 1280 },

                    height: { ideal: 720 }

                },

                audio: false

            });

        if (currentID !== sequenceID) {

            stream.getTracks()
                .forEach(track => track.stop());

            return false;

        }

        cameraStream = stream;

        $("cameraFeed").srcObject = cameraStream;

        await $("cameraFeed").play();

        return true;

    } catch (error) {

        console.error("Camera error:", error);

        stopCamera();

        return false;

    }

}


function stopCamera() {

    if (cameraStream) {

        cameraStream.getTracks()
            .forEach(track => track.stop());

        cameraStream = null;

    }

    $("cameraFeed").srcObject = null;

}


// ============================================
// AUDIO ENGINE
// ============================================

function initAudio() {

    try {

        if (!audioContext) {

            audioContext = new (
                window.AudioContext ||
                window.webkitAudioContext
            )();

        }

        if (audioContext.state === "suspended") {

            audioContext.resume().catch(console.error);

        }

    } catch (error) {

        console.log("Audio tidak tersedia.");

    }

}


function playTone(
    frequency,
    duration = 0.15,
    type = "sine",
    volume = 0.1,
    delay = 0
) {

    if (!audioContext) return;

    const oscillator =
        audioContext.createOscillator();

    const gain =
        audioContext.createGain();

    const start =
        audioContext.currentTime + delay;

    oscillator.type = type;

    oscillator.frequency.setValueAtTime(
        frequency,
        start
    );

    gain.gain.setValueAtTime(
        0.001,
        start
    );

    gain.gain.exponentialRampToValueAtTime(
        volume,
        start + 0.02
    );

    gain.gain.exponentialRampToValueAtTime(
        0.001,
        start + duration
    );

    oscillator.connect(gain);

    gain.connect(audioContext.destination);

    oscillator.start(start);

    oscillator.stop(start + duration);

}


function playScanSound() {

    playTone(880, 0.12, "sine", 0.06);

    playTone(1320, 0.08, "sine", 0.04, 0.1);

}


function playSuccessSound() {

    const notes = [523, 659, 784, 1047];

    notes.forEach((note, index) => {

        playTone(
            note,
            0.5,
            "sine",
            0.1,
            index * 0.15
        );

    });

}


function playLaunchSound() {

    if (!audioContext) return;

    const oscillator =
        audioContext.createOscillator();

    const gain =
        audioContext.createGain();

    const now = audioContext.currentTime;

    oscillator.type = "sine";

    oscillator.frequency.setValueAtTime(
        150,
        now
    );

    oscillator.frequency.exponentialRampToValueAtTime(
        35,
        now + 2
    );

    gain.gain.setValueAtTime(0.001, now);

    gain.gain.exponentialRampToValueAtTime(
        0.25,
        now + 0.08
    );

    gain.gain.exponentialRampToValueAtTime(
        0.001,
        now + 2.5
    );

    oscillator.connect(gain);

    gain.connect(audioContext.destination);

    oscillator.start();

    oscillator.stop(now + 2.5);

    const notes = [262, 392, 523, 659, 784];

    notes.forEach((note, index) => {

        playTone(
            note,
            2.5,
            "triangle",
            0.045,
            index * 0.18
        );

    });

}


// ============================================
// AI STYLE VOICE
// ============================================

function speak(message) {

    if (!("speechSynthesis" in window)) return;

    const utterance =
        new SpeechSynthesisUtterance(message);

    utterance.lang = "en-US";

    utterance.rate = 0.85;

    utterance.pitch = 0.65;

    utterance.volume = 1;

    window.speechSynthesis.speak(utterance);

}


function stopVoice() {

    if ("speechSynthesis" in window) {

        window.speechSynthesis.cancel();

    }

}


// ============================================
// PARTICLE ENGINE
// ============================================

const canvas = $("particleCanvas");

const ctx = canvas.getContext("2d");


function resizeCanvas() {

    canvas.width = window.innerWidth;

    canvas.height = window.innerHeight;

}


window.addEventListener("resize", resizeCanvas);

resizeCanvas();


function createParticles(amount = 100) {

    particles = [];

    for (let i = 0; i < amount; i++) {

        particles.push({

            x: Math.random() * canvas.width,

            y: Math.random() * canvas.height,

            vx: (Math.random() - 0.5) * 0.8,

            vy: (Math.random() - 0.5) * 0.8,

            size: Math.random() * 2 + 0.5,

            alpha: Math.random() * 0.7 + 0.2

        });

    }

}


function burstParticles() {

    particleMode = "gold";

    particles = [];

    for (let i = 0; i < 350; i++) {

        const angle =
            Math.random() * Math.PI * 2;

        const speed =
            Math.random() * 12 + 1;

        particles.push({

            x: canvas.width / 2,

            y: canvas.height / 2,

            vx: Math.cos(angle) * speed,

            vy: Math.sin(angle) * speed,

            size: Math.random() * 3 + 1,

            alpha: Math.random() * 0.8 + 0.2

        });

    }

}


function animateParticles() {

    requestAnimationFrame(animateParticles);

    if ($("launchScreen").classList.contains("hidden")) {

        return;

    }

    ctx.clearRect(
        0,
        0,
        canvas.width,
        canvas.height
    );

    particles.forEach(particle => {

        particle.x += particle.vx;

        particle.y += particle.vy;

        if (particle.x < 0)
            particle.x = canvas.width;

        if (particle.x > canvas.width)
            particle.x = 0;

        if (particle.y < 0)
            particle.y = canvas.height;

        if (particle.y > canvas.height)
            particle.y = 0;

        if (particleMode === "gold") {

            particle.vx *= 0.985;

            particle.vy *= 0.985;

        }

        const color =
            particleMode === "gold"
                ? "255, 215, 0"
                : "0, 234, 255";

        ctx.beginPath();

        ctx.arc(
            particle.x,
            particle.y,
            particle.size,
            0,
            Math.PI * 2
        );

        ctx.fillStyle =
            `rgba(${color}, ${particle.alpha})`;

        ctx.shadowBlur = 12;

        ctx.shadowColor = `rgb(${color})`;

        ctx.fill();

    });

}


createParticles();

animateParticles();


// ============================================
// OPEN LAUNCH SCREEN
// ============================================

async function openLaunchScreen(testMode = false) {

    if (!validateSettings()) return;

    initAudio();

    try {

        await saveDatabase();

    } catch (error) {

        showStatus("Tetapan gagal disimpan.", true);

        return;

    }

    $("displayPerasmi").textContent =
        settings.namaPerasmi.toUpperCase();

    $("displayMajlis").textContent =
        settings.namaMajlis.toUpperCase();

    $("adminPanel").classList.add("hidden");

    $("launchScreen").classList.remove("hidden");

    resetSequence();

    if (!testMode) {

        enterFullscreen();

    }

}


// ============================================
// SCAN PROGRESS
// ============================================

async function runProgress(
    start,
    end,
    duration,
    currentID
) {

    const startTime = performance.now();

    let lastSound = -1;

    while (true) {

        if (currentID !== sequenceID) return false;

        const elapsed =
            performance.now() - startTime;

        const ratio =
            Math.min(elapsed / duration, 1);

        const progress =
            Math.round(start + (end - start) * ratio);

        $("scanProgress").style.width =
            progress + "%";

        $("scanPercentage").textContent =
            progress + "%";

        const soundStep =
            Math.floor(progress / 10);

        if (soundStep !== lastSound) {

            playScanSound();

            lastSound = soundStep;

        }

        if (ratio >= 1) break;

        await sleep(50);

    }

    return true;

}


// ============================================
// MAIN LAUNCH SEQUENCE
// ============================================

async function startSequence() {

    if (running) return;

    running = true;

    const currentID = ++sequenceID;

    initAudio();

    stopVoice();

    particleMode = "cyan";

    createParticles();

    const cameraContainer =
        document.querySelector(".camera-container");

    cameraContainer.classList.remove("eye-mode");

    $("scanProgress").style.width = "0%";

    $("scanPercentage").textContent = "0%";

    $("scanTitle").textContent =
        "INITIALIZING BIOMETRIC SCAN";

    $("scanStatus").textContent =
        "CONNECTING TO CAMERA...";

    showPhase("scanPhase");

    playTone(440, 0.5, "triangle", 0.1);

    // CAMERA ACTIVATION

    const cameraReady =
        await startCamera(currentID);

    if (currentID !== sequenceID) return;

    document.querySelector(".camera-label")
        .textContent = cameraReady
            ? "LIVE CAMERA FEED"
            : "SIMULATION MODE";

    // PHASE 1 - FACE SCAN

    $("scanTitle").textContent =
        "ANALYZING FACIAL FEATURES";

    $("scanStatus").textContent =
        "PROCESSING FACIAL SIGNATURE...";

    speak("Initiating biometric scan.");

    await sleep(800);

    if (currentID !== sequenceID) return;

    if (!await runProgress(
        0, 60, 4000, currentID
    )) return;

    // PHASE 2 - EYE SCAN

    cameraContainer.classList.add("eye-mode");

    $("scanTitle").textContent =
        "RETINAL SCANNING";

    $("scanStatus").textContent =
        "VERIFYING IDENTITY...";

    speak("Analyzing retinal signature.");

    if (!await runProgress(
        60, 100, 3000, currentID
    )) return;

    $("scanStatus").textContent =
        "BIOMETRIC ANALYSIS COMPLETE";

    await sleep(600);

    if (currentID !== sequenceID) return;

    stopCamera();

    // PHASE 3 - ACCESS GRANTED

    showPhase("verifiedPhase");

    playSuccessSound();

    stopVoice();

    speak("Identity confirmed. Access granted.");

    await sleep(3000);

    if (currentID !== sequenceID) return;

    // PHASE 4 - WELCOME

    showPhase("welcomePhase");

    playSuccessSound();

    await sleep(4000);

    if (currentID !== sequenceID) return;

    // PHASE 5 - GRAND LAUNCH

    stopVoice();

    speak("Launch sequence initiated.");

    showPhase("grandPhase");

    burstParticles();

    playLaunchSound();

    await sleep(6000);

    if (currentID !== sequenceID) return;

    // PHASE 6 - MEDIA

    if (settings.media && mediaURL) {

        showFinalMedia();

    }

    running = false;

}


// ============================================
// FINAL MEDIA DISPLAY
// ============================================

function showFinalMedia() {

    const image = $("finalImage");

    const video = $("finalVideo");

    image.classList.add("hidden");

    video.classList.add("hidden");

    showPhase("mediaPhase");

    if (settings.media.type.startsWith("video/")) {

        video.src = mediaURL;

        video.currentTime = 0;

        video.muted = false;

        video.classList.remove("hidden");

        video.play().catch(() => {

            video.controls = true;

        });

        video.onended = () => {

            video.pause();

            video.controls = false;

            showPhase("grandPhase");

        };

    } else {

        image.src = mediaURL;

        image.classList.remove("hidden");

    }

}


// ============================================
// RESET SEQUENCE
// ============================================

function resetSequence() {

    sequenceID++;

    running = false;

    stopCamera();

    stopVoice();

    $("finalVideo").pause();

    $("finalVideo").controls = false;

    $("finalVideo").removeAttribute("src");

    $("finalVideo").load();

    $("finalImage").removeAttribute("src");

    $("finalVideo").classList.add("hidden");

    $("finalImage").classList.add("hidden");

    $("scanProgress").style.width = "0%";

    $("scanPercentage").textContent = "0%";

    document.querySelector(".camera-container")
        .classList.remove("eye-mode");

    particleMode = "cyan";

    createParticles();

    showPhase("standbyPhase");

}


// ============================================
// RETURN TO ADMIN
// ============================================

function returnToAdmin() {

    resetSequence();

    $("launchScreen").classList.add("hidden");

    $("adminPanel").classList.remove("hidden");

    exitFullscreen();

}


// ============================================
// BUTTON EVENTS
// ============================================

$("saveBtn").addEventListener(
    "click",
    saveSettings
);

$("testBtn").addEventListener(
    "click",
    () => openLaunchScreen(true)
);

$("launchBtn").addEventListener(
    "click",
    () => openLaunchScreen(false)
);

$("scanBtn").addEventListener(
    "click",
    startSequence
);

$("resetBtn").addEventListener(
    "click",
    resetSequence
);

$("exitBtn").addEventListener(
    "click",
    returnToAdmin
);

$("fullscreenBtn").addEventListener(
    "click",
    enterFullscreen
);


// ============================================
// KEYBOARD SHORTCUTS
// ============================================

document.addEventListener("keydown", event => {

    if ($("launchScreen").classList.contains("hidden")) {

        return;

    }

    if (
        event.code === "Space" &&
        !$("standbyPhase").classList.contains("hidden")
    ) {

        event.preventDefault();

        startSequence();

    }

    if (event.key.toLowerCase() === "r") {

        resetSequence();

    }

    if (event.key.toLowerCase() === "a") {

        returnToAdmin();

    }

    if (event.key.toLowerCase() === "f") {

        enterFullscreen();

    }

});


window.addEventListener("pagehide", () => {

    sequenceID++;

    stopCamera();

    stopVoice();

});


// ============================================
// INITIALIZE APPLICATION
// ============================================

async function initialize() {

    try {

        await openDatabase();

        await loadDatabase();

        $("namaPerasmi").value =
            settings.namaPerasmi || "";

        $("namaMajlis").value =
            settings.namaMajlis || "";

        renderMediaPreview();

        showStatus("✓ BIOLAUNCH SYSTEM READY");

    } catch (error) {

        showStatus(
            "Gagal membuka pangkalan data lokal.",
            true
        );

        console.error(error);

    }

}


initialize();