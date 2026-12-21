// Startup
function main() {
	// Each menu button opens the screen named in its data-screen attribute
	for (let button of document.querySelectorAll('nav button'))
		button.addEventListener('click', () => showScreen(button.dataset.screen))

	showScreen('pantry')
}

// The app is a single page: changing screen shows one section and hides all the others
function showScreen(name) {
	for (let screen of document.querySelectorAll('.screen'))
		screen.hidden = screen.id != name

	// The menu button of the open screen is highlighted
	for (let button of document.querySelectorAll('nav button'))
		button.classList.toggle('active', button.dataset.screen == name)
}

main()
