# Changelog

All notable public changes to Navigation Dropdown Menus are documented here.

## 1.0.3 - 2027-01-01

### Fixed

- Removed an invalid "Boot" entry from "Main > Pool Devices" that would appear when using a boot-only pool on internal drives.
- Names the boot entry correctly under "Main > Boot Pool" when Unraid starts from an internal boot pool.
- Keeps the boot entry under "Main > Boot Pool" when the first drive of a mirrored boot pool is missing.
- Lists the data storage of a pool that holds both boot and data under "Main > Boot Pool", in the same place as on Unraid's Main page.
- Lists pools and array disks under "Main" only while they are mounted. Before, they were also listed while the array was stopped, and their links led to a folder that was not accessible.
- Prevents an outdated Docker or VM response from ending the progress indicator of a newer start/stop action too early.
- Refreshes Docker and VM information older than 15 seconds when the browser window regains focus.
- Closes the dropdown menu again when the pointer only crosses a navigation item faster than the hover-open delay. Before, the menu opened and stayed open.
- Waits for Unraid when a VM or container takes a long time to start or stop. Before, "Execution error: timeout" appeared after 30 seconds although Unraid was still working.
- Shows the right Docker or VM state after a start, stop or pause from Unraid's Dashboard, and when the page is left while the action runs. Before, the old state could stay for up to 15 seconds.
- Shows the progress indicator also for a start or stop from Unraid's Dashboard, until the Dashboard has updated its own list, and for a VM that is started with a console or stopped by force.
- Ends the progress indicator when a container or VM does not reach the expected state, and in other open tabs when the action is finished. Before, it could turn until the menu was opened again.
- Shows within seconds that a container has stopped again right after its start, including in other open tabs. Before, the progress indicator could turn for about a minute, or the container could stay shown as started for up to 15 seconds.
- Keeps updating the progress indicator of a container or VM when starting or stopping another one from the dropdown fails at the same time. Before, the indicator could keep turning until the menu was opened again.
- Keeps all dropdown menus when a share, user or plugin name contains characters in an old text encoding. Before, one such name removed every dropdown.
- Keeps the highlighted entry when Docker or VM information is refreshed in an open menu that is used with the keyboard. Leaving the menu with Tab now closes it, as ESC already did.
- Prevents lost clicks while a progress indicator is turning.
- Lets long dropdown menus scroll normally in Safari and other browsers with the WebKit engine. Before, scrolling with the mouse wheel stopped at once.
- Keeps the dropdown menu open after a container or VM is started or stopped by touch on touch screens. Before, the menu could close in some browsers.
- Keeps all links of a long submenu reachable on narrow screens, such as phones.
- Shows apostrophes in translated menu names correctly instead of `&apos;`.
- Reuses Docker information between pages also when a container reports an incomplete WebUI address, as stopped containers do. The menu then opens faster.
- Shows or hides the start/stop controls and applies the sort mode at once after the setting was changed. Before, it could take up to 15 seconds.
- Lists an array disk that is missing but still emulated by parity, while it is mounted.
- Lists mounted remote shares whose names differ only in upper and lower case.
- Leaves no temporary file behind when saving the settings fails on a full boot drive, and writes the settings to the drive before the old file is replaced.
- Sends no background requests for Docker or VMs while Unraid hides that tab.

## 1.0.2 - 2026-10-04

### Improved

- Makes Docker, VM, and Unassigned Devices dropdowns reopen faster by reusing session data while stale information refreshes in the background.
- Keeps Docker and VM state changes synchronized between Navigation Dropdown Menus, Unraid's native Docker/VM pages, and other open browser tabs.
- Keeps Docker and VM transition feedback stable until the requested lifecycle change reaches its expected state.

### Fixed

- Prevents older Docker or VM observations from overwriting newer state after start/stop actions.
- Prevents VM start transitions from briefly showing the paused icon while the VM is still transitioning.
- Eliminates visible wobble from Docker and VM transition spinners while retaining Unraid's native Font Awesome refresh/spin appearance.
- Corrects the plugin version shown by the install-completion banner.

## 1.0.1

- Makes every top-level dropdown size to its content or the available viewport height, whichever is smaller.
- Keeps approximately 1rem of clearance between a viewport-constrained dropdown and the bottom of the browser window.
- Shows a vertical scrollbar only when additional top-level dropdown content exceeds the available viewport height.
- Removes the Plugins-only 72vh/700px scroll-height exception so all dropdowns use the same viewport rule.
- Keeps nested menus reachable when a top-level dropdown becomes viewport-constrained by rendering those nested menus inside the scrollable region.
- Removes the redundant Navigation Dropdown Menus heading from the plugin settings page.
- Adds the dedicated Unraid forum support thread to the plugin and Community Applications metadata while retaining GitHub Issues for bug reports and feature requests.

## 1.0.0

Initial public release.

- Adds individually configurable dropdown menus to the Unraid WebGUI main navigation for Main, Shares, Users, Settings, Plugins, Docker, VMs, and Tools while preserving the normal function of each parent navigation link.
- Provides configurable hover-open timings and sorting options for Shares, Users, Docker containers, and VMs.
- Displays native-style icons for all dropdown menus.
- Displays currently mounted Unassigned Devices remote shares under Main when enabled and the Unassigned Devices plugin is installed.
- Provides configurable Docker status indicators, native log buttons, WebUI buttons for running containers with valid WebUI URLs, and optional quick start/stop controls with configurable stop confirmations.
- Provides configurable VM status indicators, native log buttons, VNC Console buttons for supported running VMs, and optional quick start/stop controls with configurable stop confirmations.
- Provides configurable Docker WebUI new-tab behavior.
- Follows the active Dynamix color theme automatically.
- Does not replace or modify stock Unraid WebGUI files.
