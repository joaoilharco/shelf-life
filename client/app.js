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

	// Load the screen's data
	if (name == 'recipes')
		loadSuggestions()
}

// Recipes
// Most urgent recipes first
async function loadSuggestions() {
	let screen = document.querySelector('#recipes')
	let list = screen.querySelector('.list')
	let notice = screen.querySelector('.notice')

	let suggestions
	try {
		suggestions = await request('GET', '/api/recipes/suggestions')
	} catch (error) {
		list.replaceChildren()
		notice.textContent = error.message
		notice.hidden = false
		return
	}

	// Cleared here so cards don't repeat
	list.replaceChildren()
	notice.textContent = 'Add products to your pantry to get recipe suggestions.'
	notice.hidden = suggestions.length > 0

	for (let recipe of suggestions)
		list.append(createRecipeCard(recipe))
}

// Fills one recipe card
function createRecipeCard(recipe) {
	let card = document.querySelector('#recipe-card').content.cloneNode(true)

	card.querySelector('.title').textContent = recipe.title
	let servings = recipe.servings == 1 ? 'serving' : 'servings'
	card.querySelector('.details').textContent = `${recipe.minutes} min · ${recipe.servings} ${servings}`

	// Products used
	for (let product of recipe.usedProducts) {
		let item = document.createElement('li')
		item.textContent = `${product.name} · expires ${formatDate(product.expiresAt)}`
		card.querySelector('.products').append(item)
	}

	return card
}

// "2026-12-22T00:00:00.000Z" → "22 Dec 2026" (UTC)
function formatDate(date) {
	return new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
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
