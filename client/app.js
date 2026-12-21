// Address of the Node server. While developing it runs on this computer.
const SERVER = 'http://localhost:3000'

// Startup
async function main() {
	// Each menu button opens the screen named in its data-screen attribute
	for (let button of document.querySelectorAll('nav button'))
		button.addEventListener('click', () => showScreen(button.dataset.screen))

	// If the token saved from the last time is still valid, the user goes straight to the pantry
	try {
		await request('GET', '/api/sessions')
		showScreen('pantry')
	} catch {
		showScreen('login')
	}
}

// The app is a single page: changing screen shows one section and hides all the others
function showScreen(name) {
	for (let screen of document.querySelectorAll('.screen'))
		screen.hidden = screen.id != name

	// The menu button of the open screen is highlighted
	for (let button of document.querySelectorAll('nav button'))
		button.classList.toggle('active', button.dataset.screen == name)

	// The menu is only for logged in users
	document.querySelector('nav').hidden = name == 'login'
}

// Sends a request to the server and returns the JSON it answers.
// If the server answers with an error, it throws it, with the server's message (e.g. "Wrong username or password").
async function request(method, path, body) {
	let headers = { 'Content-Type': 'application/json' }

	// The token saved at login says who the user is
	let token = localStorage.getItem('token')
	if (token)
		headers['Authorization'] = 'Bearer ' + token

	let response
	try {
		response = await fetch(SERVER + path, { method, headers, body: JSON.stringify(body) })
	} catch {
		throw new Error('Could not reach the server')
	}

	let data = await response.json()
	if (!response.ok)
		throw new Error(data.error)

	return data
}

main()
