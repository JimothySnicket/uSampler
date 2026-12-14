// Open the docked Side Panel when the user clicks the uSampler toolbar icon.
function configureSidePanel() {
    if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
        chrome.sidePanel
            .setPanelBehavior({ openPanelOnActionClick: true })
            .catch((err) => console.error('[uSampler] Failed to set sidePanel behavior:', err));
    }
}

chrome.runtime.onInstalled.addListener(configureSidePanel);
chrome.runtime.onStartup.addListener(configureSidePanel);
configureSidePanel();
