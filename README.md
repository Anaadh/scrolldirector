# Scroll Director

Scroll Director is a Chrome Extension that helps you record, edit, and playback smooth scroll sequences on any website. Perfect for creating demo videos, testing scroll animations, or just automating page navigation.

## Features

*   **📍 Record Points**: Capture scroll positions instantly.
*   **▶ Playback**: Smoothly animate between points.
*   **🎨 Styling**: Label your steps and color-code them (using After Effects colors!).
*   **💾 Save & Load**: Store multiple flow presets for different websites.
*   **📤 Import/Export**: Share your flows as JSON files.
*   **⚡ Auto-Inject**: Works even after reloads or on pre-opened tabs.

## Installation

1.  Clone this repository.
2.  Open Chrome and go to `chrome://extensions`.
3.  Enable **Developer Mode** (top right).
4.  Click **Load Unpacked**.
5.  Select the folder containing this extension.

## Usage

1.  Open any website.
2.  Scroll to a position and click **Record Current Position**.
3.  Add more points as needed.
4.  Customize:
    *   **Label**: Name your step (e.g., "Intro").
    *   **Color**: Pick a color tag.
    *   **T (Travel)**: Duration to scroll *to* this point.
    *   **W (Wait)**: Duration to *pause* at this point.
    *   **Easing**: Choose the animation curve (Smooth, Linear, etc.).
5.  Click **▶ PLAY SCENE** to watch it happen!

## Managing Flows

*   **Save**: Type a name and hit Save. (Auto-detects current website domain).
*   **Load**: Select a saved flow from the dropdown.
*   **Export/Import**: Use the Advanced menu to backup flows to JSON.

## License

MIT
