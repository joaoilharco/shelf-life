const { app, BrowserWindow } = require('electron')

// Electron starts here: when it is ready, it opens the app window
async function main() {
	await app.whenReady()
	createWindow()

	// On Windows and Linux the app closes when its window is closed
	app.on('window-all-closed', () => app.quit())
}

// The window shows index.html, the single page of the app
function createWindow() {
	let window = new BrowserWindow({
		width: 1100,
		height: 750,
		minWidth: 700,
		minHeight: 500,
		title: 'Shelf Life',
		// Hides the Windows title bar, but keeps its buttons (minimize, maximize, close) on top of the page.
		// The colour and the height are the same as .titlebar in style.css.
		titleBarStyle: 'hidden',
		titleBarOverlay: {
			color: '#1f4a33',
			symbolColor: '#ffffff',
			height: 36
		}
	})

	window.removeMenu()
	window.loadFile('index.html')
}

main()
