// Address of the Node server. While developing it runs on this computer.
const SERVER = 'http://localhost:3000'

// Startup
async function main() {
	// Each menu button opens the screen named in its data-screen attribute
	for (let button of document.querySelectorAll('nav button[data-screen]'))
		button.addEventListener('click', () => showScreen(button.dataset.screen))

	document.querySelector('#login form').addEventListener('submit', login)
	document.querySelector('nav .logout').addEventListener('click', logout)

	// Back button of a recipe
	document.querySelector('#recipes .back').addEventListener('click', loadSuggestions)

	// If the token saved from the last time is still valid, the user goes straight to the pantry
	try {
		let user = await request('GET', '/api/sessions')
		showUsername(user.username)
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

// Login
// "Log in" sends the username and password to /api/sessions, "Create account" sends them to /api/users.
// Both answer with a token, which is saved so the user stays logged in when the app is opened again.
async function login(event) {
	// Without this the form would reload the page
	event.preventDefault()

	let form = event.target
	let errorText = form.querySelector('.error')
	let fields = { username: form.username.value, password: form.password.value }

	// event.submitter is the button that was clicked
	let path = event.submitter.value == 'signup' ? '/api/users' : '/api/sessions'

	let user
	try {
		user = await request('POST', path, fields)
	} catch (error) {
		// E.g. "Wrong username or password" or "That username is already taken"
		errorText.textContent = error.message
		errorText.hidden = false
		return
	}

	localStorage.setItem('token', user.token)
	form.reset()
	errorText.hidden = true
	showUsername(user.username)
	showScreen('pantry')
}

// The server deletes the session, and the app forgets the token
async function logout() {
	try {
		await request('DELETE', '/api/sessions')
	} catch {
		// Even if the server can't be reached, the user leaves on this computer
	}

	localStorage.removeItem('token')
	showScreen('login')
}

// The name at the bottom of the menu
function showUsername(username) {
	document.querySelector('nav .username').textContent = username
}

// Recipes
// Most urgent recipes first
async function loadSuggestions() {
	let screen = document.querySelector('#recipes')
	let list = screen.querySelector('.list')
	let notice = screen.querySelector('.notice')

	// Show the list
	screen.querySelector('.suggestions').hidden = false
	screen.querySelector('.detail').hidden = true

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
	card.querySelector('.details').textContent = formatDetails(recipe)

	// Products used
	for (let product of recipe.usedProducts) {
		let item = document.createElement('li')
		item.textContent = `${product.name} · expires ${formatDate(product.expiresAt)}`
		card.querySelector('.products').append(item)
	}

	// Click opens the recipe
	card.querySelector('.card').addEventListener('click', () => loadRecipe(recipe._id))

	return card
}

// Shows one recipe
async function loadRecipe(id) {
	let screen = document.querySelector('#recipes')
	let detail = screen.querySelector('.detail')

	let recipe
	try {
		recipe = await request('GET', '/api/recipes/' + id)
	} catch (error) {
		let notice = screen.querySelector('.notice')
		notice.textContent = error.message
		notice.hidden = false
		return
	}

	detail.querySelector('.title').textContent = recipe.title
	detail.querySelector('.details').textContent = formatDetails(recipe)

	// Clear the last recipe
	let ingredients = detail.querySelector('.ingredients')
	ingredients.replaceChildren()
	for (let ingredient of recipe.ingredients) {
		let item = document.createElement('li')
		// "3 Eggs" or "200 g Pasta"
		let unit = ingredient.unit == 'unit' ? '' : ingredient.unit + ' '
		item.textContent = `${ingredient.amount} ${unit}${ingredient.name}`

		let label = document.createElement('span')
		label.textContent = ingredient.atHome ? 'At home' : 'To buy'
		label.className = ingredient.atHome ? 'home' : 'buy'
		item.append(label)

		ingredients.append(item)
	}

	let steps = detail.querySelector('.steps')
	steps.replaceChildren()
	for (let step of recipe.steps) {
		let item = document.createElement('li')
		item.textContent = step
		steps.append(item)
	}

	// Show the recipe
	screen.querySelector('.suggestions').hidden = true
	detail.hidden = false
	// Start at the top
	document.querySelector('main').scrollTop = 0
}

// "25 min · 2 servings"
function formatDetails(recipe) {
	let servings = recipe.servings == 1 ? 'serving' : 'servings'
	return `${recipe.minutes} min · ${recipe.servings} ${servings}`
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
