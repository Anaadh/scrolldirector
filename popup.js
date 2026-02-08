// Load session and flow list when popup opens
document.addEventListener('DOMContentLoaded', () => {
    restoreSession();
    // Small delay to ensure storage is ready, though usually instant
    setTimeout(refreshFlowList, 50);
});

document.getElementById('addPoint').addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    // Ask the page for the current scroll Y
    sendMessageToContentScript(tab.id, { action: "getScroll" }, (response) => {
        if (response) {
            addToList(response.scrollY);
            saveSession(); // Save after adding
        }
    });
});

document.getElementById('play').addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const sequence = getSequenceFromUI();

    if (sequence.length === 0) {
        return showStatus("❌ Add points first!", "red");
    }

    const shouldRefresh = document.getElementById('refreshToggle').checked;

    if (shouldRefresh) {
        // If refreshing, store the sequence and reload
        await chrome.storage.local.set({
            pendingSequence: sequence
        });
        chrome.tabs.reload(tab.id);
    } else {
        // Send the sequence to the page to execute immediately
        sendMessageToContentScript(tab.id, { action: "play", sequence: sequence });
    }
});

document.getElementById('saveFlow').addEventListener('click', async () => {
    const name = document.getElementById('flowName').value;
    if (!name) return showStatus('⚠️ Enter flow name', 'orange');

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const url = new URL(tab.url);
    const domain = url.hostname;

    const sequence = getSequenceFromUI();
    if (sequence.length === 0) return showStatus("❌ Nothing to save!", "red");

    const flowData = {
        domain: domain,
        sequence: sequence,
        refresh: document.getElementById('refreshToggle').checked,
        updated: Date.now()
    };

    const key = `flow_${name}`;
    chrome.storage.local.get([key], (result) => {
        if (result[key]) {
            if (!confirm(`Flow "${name}" already exists. Overwrite?`)) {
                return;
            }
        }

        chrome.storage.local.set({ [key]: flowData }, () => {
            showStatus(`✅ Saved "${name}"`, "green");
            refreshFlowList();
        });
    });
});

document.getElementById('loadFlow').addEventListener('click', async () => {
    const name = document.getElementById('flowName').value;
    if (!name) return showStatus('⚠️ Enter flow name', 'orange');

    const key = `flow_${name}`;
    chrome.storage.local.get([key], async (result) => {
        const flowData = result[key];
        if (!flowData) return showStatus('❌ Flow not found', 'red');

        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const url = new URL(tab.url);
        const currentDomain = url.hostname;

        if (flowData.domain !== currentDomain) {
            if (!confirm(`⚠️ Domain Mismatch!\nSaved for: ${flowData.domain}\nCurrent: ${currentDomain}\nLoad anyway?`)) {
                return;
            }
        }

        // Restore UI
        renderSequence(flowData.sequence);
        document.getElementById('refreshToggle').checked = flowData.refresh || false;
        saveSession(); // Save after loading
        showStatus(`✅ Loaded "${name}"`, "green");
    });
});

document.getElementById('deleteFlow').addEventListener('click', () => {
    const name = document.getElementById('flowName').value;
    if (!name) return showStatus('⚠️ Enter flow name', 'orange');

    const key = `flow_${name}`;
    chrome.storage.local.get([key], (result) => {
        if (!result[key]) return showStatus('❌ Flow not found', 'red');

        if (confirm(`Delete flow "${name}"?`)) {
            chrome.storage.local.remove([key], () => {
                showStatus(`🗑️ Deleted "${name}"`, "black");
                document.getElementById('flowName').value = '';
                refreshFlowList();
            });
        }
    });
});



document.getElementById('exportFlow').addEventListener('click', () => {
    const name = document.getElementById('flowName').value;
    const sequence = getSequenceFromUI();

    if (sequence.length === 0) return showStatus('⚠️ No points to export', 'orange');

    const flowData = {
        name: name || "Untitled Flow",
        description: "Scroll Director Flow",
        refresh: document.getElementById('refreshToggle').checked,
        sequence: sequence,
        exportedAt: new Date().toISOString()
    };

    const blob = new Blob([JSON.stringify(flowData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `${name || 'scroll_flow'}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showStatus('✅ Exported JSON', 'green');
});

document.getElementById('importFlowBtn').addEventListener('click', () => {
    document.getElementById('importFile').click();
});

document.getElementById('importFile').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
        try {
            const flowData = JSON.parse(event.target.result);

            if (flowData.sequence && Array.isArray(flowData.sequence)) {
                renderSequence(flowData.sequence);

                if (flowData.name) {
                    document.getElementById('flowName').value = flowData.name;
                }

                if (flowData.refresh !== undefined) {
                    document.getElementById('refreshToggle').checked = flowData.refresh;
                }

                saveSession();
                showStatus('✅ Imported Flow', 'green');
            } else {
                showStatus('❌ Invalid JSON format', 'red');
            }
        } catch (err) {
            console.error(err);
            showStatus('❌ Error reading file', 'red');
        }
    };
    reader.readAsText(file);
    // Reset input so same file can be selected again
    e.target.value = '';
});

document.getElementById('clear').addEventListener('click', () => {
    if (confirm("Clear all points?")) {
        document.getElementById('list').innerHTML = '';
        saveSession(); // Save after clearing
        showStatus("Cleared", "black");
    }
});

function showStatus(msg, color = "black") {
    const statusDiv = document.getElementById('status');
    statusDiv.textContent = msg;
    statusDiv.style.color = color;
    setTimeout(() => {
        if (statusDiv.textContent === msg) statusDiv.textContent = "";
    }, 3000);
}

function refreshFlowList() {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (!tabs[0]) return;
        const currentDomain = new URL(tabs[0].url).hostname;

        chrome.storage.local.get(null, (items) => {
            const list = document.getElementById('flowList');
            list.innerHTML = ''; // Clear existing

            const keys = Object.keys(items).sort();

            keys.forEach(key => {
                if (key.startsWith('flow_')) {
                    const flowData = items[key];
                    // Only show flows that belong to this domain (or if domain is missing for legacy flows)
                    if (flowData.domain === currentDomain) {
                        const name = key.replace('flow_', '');
                        const opt = document.createElement('option');
                        opt.value = name;
                        list.appendChild(opt);
                    }
                }
            });
        });
    });
}

// Auto-save on input changes in global fields
document.getElementById('flowName').addEventListener('input', (e) => {
    saveSession();
    // If the typed value matches a saved flow exactly, maybe we could highlight it?
    // But standard datalist behavior is to just filter.
});
document.getElementById('flowName').addEventListener('focus', refreshFlowList);
document.getElementById('flowName').addEventListener('click', refreshFlowList);
document.getElementById('refreshToggle').addEventListener('change', saveSession);

// Helper to get data from UI
function getSequenceFromUI() {
    const sequence = [];
    document.querySelectorAll('.point').forEach(div => {
        sequence.push({
            label: div.querySelector('.point-label').value,
            y: parseInt(div.querySelector('.y-val').value),
            duration: parseFloat(div.querySelector('.dur').value),
            stay: parseFloat(div.querySelector('.stay').value) || 0,
            easing: div.querySelector('.ease').value,
            color: div.querySelector('.color-label').value
        });
    });
    return sequence;
}

function addToList(y) {
    // Default values
    createPointUI({ label: '', y, duration: 2.0, stay: 1.0, easing: 'easeInOutQuad', color: '#cccccc' });
}

function renderSequence(sequence) {
    document.getElementById('list').innerHTML = '';
    sequence.forEach(step => createPointUI(step));
}

function createPointUI(step) {
    const div = document.createElement('div');
    div.className = 'point';
    div.style.borderLeft = `5px solid ${step.color || '#cccccc'}`;
    div.style.paddingLeft = '5px';

    div.innerHTML = `
        <div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap;">
            <input type="color" class="color-label" value="${step.color || '#cccccc'}" list="aeColors" style="width:20px; height:20px; padding:0; border:none; background:none; cursor:pointer;" title="Label Color">
            <datalist id="aeColors">
                <option value="#B53838">Red</option>
                <option value="#E4D84C">Yellow</option>
                <option value="#A9CBC7">Aqua</option>
                <option value="#E5BCC9">Pink</option>
                <option value="#A47BA2">Lavender</option>
                <option value="#F46CBD">Peach</option>
                <option value="#EBB460">Sea Foam</option>
                <option value="#3E7EAA">Blue</option>
                <option value="#4CA66B">Green</option>
                <option value="#A89677">Sandstone</option>
                <option value="#731963">Purple</option>
                <option value="#E28E24">Orange</option>
                <option value="#615033">Brown</option>
                <option value="#B0B0B0">None</option>
            </datalist>
            
            <input type="text" class="point-label" value="${step.label || ''}" placeholder="Label..." style="width: 80px; padding: 2px" title="Step Label">

            <label style="font-size:10px; color:#666;">Y:</label>
            <input type="number" class="y-val" value="${Math.round(step.y)}" style="width: 50px;" title="Scroll Y Position">
            
            <label style="font-size:10px; color:#666;">T:</label>
            <input type="number" class="dur" value="${step.duration}" step="0.5" placeholder="Sec" style="width: 40px;" title="Duration (seconds)">
            
            <label style="font-size:10px; color:#666;">W:</label>
            <input type="number" class="stay" value="${step.stay || 0}" step="0.5" placeholder="Sec" style="width: 40px;" title="Stay/Wait (seconds)">
            
            <select class="ease" style="width: 65px; padding: 2px;" title="Easing Function">
                <option value="linear" ${step.easing === 'linear' ? 'selected' : ''}>Linear</option>
                <option value="easeInQuad" ${step.easing === 'easeInQuad' ? 'selected' : ''}>In</option>
                <option value="easeOutQuad" ${step.easing === 'easeOutQuad' ? 'selected' : ''}>Out</option>
                <option value="easeInOutQuad" ${step.easing === 'easeInOutQuad' || !step.easing ? 'selected' : ''}>Smooth</option>
                <option value="easeOutCubic" ${step.easing === 'easeOutCubic' ? 'selected' : ''}>Slow End</option>
            </select>
            <div style="display:flex; flex-direction:column; gap:2px; margin-right:2px;">
                <button class="move-up-btn" style="width:18px; height:12px; font-size:8px; padding:0; line-height:10px;" title="Move Up">▲</button>
                <button class="move-down-btn" style="width:18px; height:12px; font-size:8px; padding:0; line-height:10px;" title="Move Down">▼</button>
            </div>
            <button class="update-btn" style="width:20px; margin:0; padding: 0; color:blue;" title="Update Y to Current Scroll">↻</button>
            <button class="remove-btn" style="width:20px; margin:0; padding: 0; color:red;" title="Remove Point">x</button>
        </div>
    `;

    // Add event listeners for auto-save
    div.querySelectorAll('input, select').forEach(el => {
        el.addEventListener('change', () => {
            // Update border color immediately when color input changes
            if (el.classList.contains('color-label')) {
                div.style.borderLeftColor = el.value;
            }
            saveSession();
        });
        el.addEventListener('input', saveSession);
    });

    // Handle update button
    div.querySelector('.update-btn').addEventListener('click', async () => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        sendMessageToContentScript(tab.id, { action: "getScroll" }, (response) => {
            if (response) {
                div.querySelector('.y-val').value = Math.round(response.scrollY);
                saveSession();
                const originalsBg = div.style.backgroundColor;
                div.style.backgroundColor = "#e8f5e9";
                setTimeout(() => div.style.backgroundColor = originalsBg, 500);
            }
        });
    });

    // Handle move buttons
    div.querySelector('.move-up-btn').addEventListener('click', () => {
        if (div.previousElementSibling) {
            div.parentNode.insertBefore(div, div.previousElementSibling);
            saveSession();
        }
    });

    div.querySelector('.move-down-btn').addEventListener('click', () => {
        if (div.nextElementSibling) {
            div.parentNode.insertBefore(div.nextElementSibling, div);
            saveSession();
        }
    });

    // Handle remove button
    div.querySelector('.remove-btn').addEventListener('click', () => {
        div.remove();
        saveSession();
    });

    document.getElementById('list').appendChild(div);
}

// Session Persistence
function saveSession() {
    const sessionCallback = () => {
        if (chrome.runtime.lastError) {
            console.log('Error saving session:', chrome.runtime.lastError);
        }
    };

    const sessionData = {
        sequence: getSequenceFromUI(),
        flowName: document.getElementById('flowName').value,
        refresh: document.getElementById('refreshToggle').checked
    };

    chrome.storage.local.set({ 'currentSession': sessionData }, sessionCallback);
}

function restoreSession() {
    chrome.storage.local.get(['currentSession'], (result) => {
        const session = result.currentSession;
        if (session) {
            if (session.flowName) document.getElementById('flowName').value = session.flowName;
            if (session.refresh !== undefined) document.getElementById('refreshToggle').checked = session.refresh;
            if (session.sequence && session.sequence.length > 0) {
                renderSequence(session.sequence);
            }
        }
    });
}

// Helper: Send message with retry mechanism
function sendMessageToContentScript(tabId, message, callback) {
    // Attempt to send message
    chrome.tabs.sendMessage(tabId, message, (response) => {
        // Check for error (this reads the property and suppresses "Unchecked..." warning)
        const error = chrome.runtime.lastError;

        if (error) {
            console.log("⚠️ Content script unavailable/sleeping. Attempting injection...", error.message);

            // Programmatically inject content script
            chrome.scripting.executeScript({
                target: { tabId: tabId },
                files: ['content.js']
            }, () => {
                const injectError = chrome.runtime.lastError;
                if (injectError) {
                    console.error("❌ Injection error:", injectError.message);
                    return showStatus("❌ Cannot run on this page", "red");
                }

                // Retry message after short delay to let script initialize
                setTimeout(() => {
                    chrome.tabs.sendMessage(tabId, message, (retryResponse) => {
                        const retryError = chrome.runtime.lastError;
                        if (retryError) {
                            console.error("❌ Retry failed:", retryError.message);
                            // Even after injection, it failed. This might be a restricted page (chrome://)
                            showStatus("❌ Page not supported", "red");
                        } else if (callback) {
                            callback(retryResponse);
                        }
                    });
                }, 100);
            });
        } else if (callback) {
            // Success on first try
            callback(response);
        }
    });
}
