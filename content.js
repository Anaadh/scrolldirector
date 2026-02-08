// Listen for messages from the popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {

    if (request.action === "getScroll") {
        sendResponse({ scrollY: window.scrollY });
    }

    if (request.action === "play") {
        runSequence(request.sequence);
    }
});

// Check for auto-play sequence on load (triggered by refresh toggle)
chrome.storage.local.get(['pendingSequence'], (result) => {
    if (result.pendingSequence && result.pendingSequence.length > 0) {
        console.log("🎬 Auto-playing sequence after refresh...");

        // Clear storage so it doesn't run again on next legitimate reload
        chrome.storage.local.remove(['pendingSequence']);

        // Attempt to prevent browser scroll restoration interfering
        if ('scrollRestoration' in history) {
            history.scrollRestoration = 'manual';
        }

        // Wait a brief moment for page layout to settle
        setTimeout(() => {
            window.scrollTo(0, 0);

            // Add a small delay after scroll to top before starting the sequence
            setTimeout(() => {
                runSequence(result.pendingSequence);
            }, 100);
        }, 500);
    }
});

// Easing Functions
const EasingFunctions = {
    linear: t => t,
    easeInQuad: t => t * t,
    easeOutQuad: t => t * (2 - t),
    easeInOutQuad: t => t < .5 ? 2 * t * t : -1 + (4 - 2 * t) * t,
    easeInCubic: t => t * t * t,
    easeOutCubic: t => (--t) * t * t + 1,
    easeInOutCubic: t => t < .5 ? 4 * t * t * t : (t - 1) * (2 * t - 2) * (2 * t - 2) + 1
};

// The Smooth Scroll Logic
async function runSequence(timeline) {
    console.log("🎬 Starting Sequence...", timeline);

    for (const step of timeline) {
        const startY = window.scrollY;
        // Check if easing is present, otherwise use default
        const easeName = step.easing || 'easeInOutQuad';
        console.log(`Step: Moving from ${startY} to ${step.y} in ${step.duration}s with ${easeName}`);

        const targetY = step.y;
        const distance = targetY - startY;
        const durationMs = step.duration * 1000;
        const startTime = performance.now();

        // Get easing function
        const easingFn = EasingFunctions[easeName] || EasingFunctions.easeInOutQuad;

        // If duration is 0, jump instantly
        if (durationMs === 0) {
            window.scrollTo(0, targetY);
            continue;
        }

        // Animate
        await new Promise(resolve => {
            function animate(currentTime) {
                const elapsed = currentTime - startTime;
                const progress = Math.min(elapsed / durationMs, 1);
                const easeVal = easingFn(progress);

                window.scrollTo(0, startY + (distance * easeVal));

                if (progress < 1) {
                    requestAnimationFrame(animate);
                } else {
                    resolve();
                }
            }
            requestAnimationFrame(animate);
        });

        // Handle "Stay" duration
        if (step.stay && step.stay > 0) {
            console.log(`Waiting for ${step.stay}s...`);
            await new Promise(r => setTimeout(r, step.stay * 1000));
        }
    }
    console.log("✅ Sequence Complete");
}
