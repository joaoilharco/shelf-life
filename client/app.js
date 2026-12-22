// Address of the Node server, running on the group VM (needs the UC VPN).
const SERVER = 'http://10.17.0.188:3000'

// Startup
async function main() {
	// The arrows of the title bar. They change the URL, and popstate runs when that happens.
	document.querySelector('.titlebar .previous').addEventListener('click', () => history.back())
	document.querySelector('.titlebar .next').addEventListener('click', () => history.forward())
	window.addEventListener('popstate', showCurrentUrl)

	// Each menu button opens the screen named in its data-screen attribute
	for (let button of document.querySelectorAll('nav button[data-screen]'))
		button.addEventListener('click', () => openUrl('#' + button.dataset.screen))

	document.querySelector('#login form').addEventListener('submit', login)
	document.querySelector('nav .logout').addEventListener('click', logout)

	// Form to add a product
	let form = document.querySelector('#pantry form')
	document.querySelector('#pantry .open-form').addEventListener('click', openProductForm)
	form.querySelector('.cancel').addEventListener('click', closeProductForm)
	form.elements.search.addEventListener('input', searchIngredients)
	form.addEventListener('submit', addProduct)

	// Back button of a recipe
	document.querySelector('#recipes .back').addEventListener('click', () => openUrl('#recipes'))

	// Form to add a shopping item
	let shoppingForm = document.querySelector('#shopping form')
	shoppingForm.elements.search.addEventListener('input', searchIngredients)
	shoppingForm.addEventListener('submit', addShoppingItem)
	document.querySelector('#shopping .move').addEventListener('click', moveToPantry)

	// If the token saved from the last time is still valid, the user goes straight to the pantry
	try {
		let user = await request('GET', '/api/sessions')
		showUsername(user.username)
		openFirstScreen()
	} catch {
		showScreen('login')
	}
}

// Each screen has its own URL: #pantry, #recipes, #recipes/<id> and #shopping.
// pushState adds the new URL to the history, so the user can go back to the one before.
function openUrl(url) {
	if (location.hash != url)
		history.pushState(null, '', url)
	showCurrentUrl()
}

// After logging in. replaceState changes the URL without adding a new one to the history.
function openFirstScreen() {
	history.replaceState(null, '', '#pantry')
	showCurrentUrl()
}

// Shows the screen of the URL, e.g. "#recipes/123" is the screen "recipes" with the recipe "123"
function showCurrentUrl() {
	// After logging out, going back can't open the screens again
	if (!localStorage.getItem('token'))
		return showScreen('login')

	let [name, recipeId] = location.hash.slice(1).split('/')
	showScreen(name, recipeId)
}

// The app is a single page: changing screen shows one section and hides all the others
function showScreen(name, recipeId) {
	for (let screen of document.querySelectorAll('.screen'))
		screen.hidden = screen.id != name

	// The menu button of the open screen is highlighted
	for (let button of document.querySelectorAll('nav button'))
		button.classList.toggle('active', button.dataset.screen == name)

	// The menu is only for logged in users
	document.querySelector('nav').hidden = name == 'login'
	document.querySelector('.titlebar .history').hidden = name == 'login'

	// Empty both forms, so no old ingredient stays chosen
	closeProductForm()
	resetShoppingForm()

	// Load the screen's data
	if (name == 'pantry')
		loadProducts()
	if (name == 'recipes' && recipeId)
		loadRecipe(recipeId)
	if (name == 'recipes' && !recipeId)
		loadSuggestions()
	if (name == 'shopping')
		loadShoppingItems()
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
	openFirstScreen()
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

// Pantry
// The user's products, the server already sends them with the ones that expire first at the top
async function loadProducts() {
	let screen = document.querySelector('#pantry')
	let list = screen.querySelector('.products')
	let notice = screen.querySelector('.notice')

	let products
	try {
		products = await request('GET', '/api/products')
	} catch (error) {
		list.replaceChildren()
		notice.textContent = error.message
		notice.hidden = false
		return
	}

	// Cleared here so rows don't repeat
	list.replaceChildren()
	notice.textContent = 'Your pantry is empty. Add the products you have at home.'
	notice.hidden = products.length > 0

	for (let product of products)
		list.append(createProductRow(product))
}

// Fills one product row
function createProductRow(product) {
	let row = document.querySelector('#product-row').content.cloneNode(true)
	let item = row.querySelector('.product')
	let daysLeft = getDaysLeft(product.expiresAt)

	// The 3 colours: expired or expires today, expires in the next 3 days, still ok
	if (daysLeft <= 0)
		item.classList.add('expired')
	else if (daysLeft <= 3)
		item.classList.add('soon')
	else
		item.classList.add('ok')

	// "1 l · Fridge" or "6 units · Cupboard"
	let unit = product.unit
	if (unit == 'unit' && product.quantity != 1)
		unit = 'units'
	let location = product.location[0].toUpperCase() + product.location.slice(1)

	row.querySelector('.name').textContent = product.name
	row.querySelector('.details').textContent = `${product.quantity} ${unit} · ${location}`
	row.querySelector('.expiry').textContent = formatDaysLeft(daysLeft)

	// Finished: it ran out and goes to the shopping list. Wasted: it was thrown away.
	row.querySelector('.finish').addEventListener('click', () => changeProductStatus(product._id, 'finish'))
	row.querySelector('.waste').addEventListener('click', () => changeProductStatus(product._id, 'waste'))

	// Each row has its own edit form, hidden until "Edit" is clicked
	let form = row.querySelector('form')
	row.querySelector('.edit').addEventListener('click', () => openEditForm(form, product))
	form.querySelector('.cancel').addEventListener('click', () => form.hidden = true)
	form.addEventListener('submit', event => saveProduct(event, product._id))

	return row
}

// The form starts with the product's values, so the user only changes what they want
function openEditForm(form, product) {
	// form.elements.name and not form.name, because form.name is the name of the form itself
	form.elements.name.value = product.name
	form.elements.quantity.value = product.quantity
	form.elements.unit.value = product.unit
	form.elements.location.value = product.location
	// "2026-12-29T00:00:00.000Z" → "2026-12-29", the way the date input wants it
	form.elements.expiresAt.value = product.expiresAt.slice(0, 10)

	form.querySelector('.error').hidden = true
	form.hidden = false
}

// PATCH /api/products/<id> with the new values
async function saveProduct(event, id) {
	// Without this the form would reload the page
	event.preventDefault()

	let form = event.target
	let fields = {
		name: form.elements.name.value,
		quantity: Number(form.elements.quantity.value),
		unit: form.elements.unit.value,
		location: form.elements.location.value,
		expiresAt: form.elements.expiresAt.value
	}

	try {
		await request('PATCH', '/api/products/' + id, fields)
	} catch (error) {
		// E.g. "Quantity must be a number above 0": if it ran out, the user clicks "Finished" instead
		let errorText = form.querySelector('.error')
		errorText.textContent = error.message
		errorText.hidden = false
		return
	}

	// The date may have changed, so the order and the colours are loaded again
	loadProducts()
}

// action is "finish" or "waste", the end of the route: /api/products/<id>/finish or /api/products/<id>/waste
async function changeProductStatus(id, action) {
	try {
		await request('POST', `/api/products/${id}/${action}`)
	} catch (error) {
		let notice = document.querySelector('#pantry .notice')
		notice.textContent = error.message
		notice.hidden = false
		return
	}

	// The product left the pantry, so the list is loaded again
	loadProducts()
}

// Adding a product
// The ingredient picked from the suggestions. It is null while the user is still typing.
let chosenIngredient = null

function openProductForm() {
	let form = document.querySelector('#pantry form')
	form.hidden = false
	form.elements.search.focus()
}

function closeProductForm() {
	let form = document.querySelector('#pantry form')
	form.reset()
	form.hidden = true
	form.querySelector('.suggestions').hidden = true
	form.querySelector('.error').hidden = true
	chosenIngredient = null
}

// Runs at each letter typed: asks the server for the ingredients with that text and shows them under the input
async function searchIngredients(event) {
	// The pantry form or the shopping form
	let form = event.target.form
	let suggestions = form.querySelector('.suggestions')
	let search = form.elements.search.value.trim()

	// The text changed, so the ingredient chosen before no longer counts
	chosenIngredient = null

	if (search == '') {
		suggestions.hidden = true
		return
	}

	let ingredients
	try {
		ingredients = await request('GET', '/api/ingredients?search=' + encodeURIComponent(search))
	} catch {
		return
	}

	// If the user typed more letters while waiting, a newer search is on its way and this one is ignored
	if (form.elements.search.value.trim() != search)
		return

	suggestions.replaceChildren()
	for (let ingredient of ingredients) {
		let item = document.createElement('li')
		item.textContent = ingredient.name
		item.addEventListener('click', () => chooseIngredient(form, ingredient))
		suggestions.append(item)
	}

	suggestions.hidden = ingredients.length == 0
}

// The user clicked an ingredient: its name goes into the input and the expiry date is suggested
function chooseIngredient(form, ingredient) {
	chosenIngredient = ingredient
	form.elements.search.value = ingredient.name
	form.querySelector('.suggestions').hidden = true

	// Today + the days the ingredient usually lasts. The user can still change it.
	// Only the pantry form has a date.
	if (form.elements.expiresAt)
		form.elements.expiresAt.value = getDateFromToday(ingredient.shelfDays)
}

async function addProduct(event) {
	// Without this the form would reload the page
	event.preventDefault()

	let form = event.target
	let errorText = form.querySelector('.error')

	if (!chosenIngredient) {
		errorText.textContent = 'Choose an ingredient from the list'
		errorText.hidden = false
		return
	}

	// form.elements.name and not form.name, because form.name is the name of the form itself
	let fields = {
		ingredientId: chosenIngredient._id,
		quantity: Number(form.elements.quantity.value),
		unit: form.elements.unit.value,
		location: form.elements.location.value,
		expiresAt: form.elements.expiresAt.value
	}

	// Without a name the server uses the ingredient name
	if (form.elements.name.value.trim() != '')
		fields.name = form.elements.name.value

	try {
		await request('POST', '/api/products', fields)
	} catch (error) {
		errorText.textContent = error.message
		errorText.hidden = false
		return
	}

	closeProductForm()
	loadProducts()
}

// 7 → the date 7 days from today, written like the date input wants it: "2026-12-29"
function getDateFromToday(days) {
	let date = new Date()
	date.setUTCDate(date.getUTCDate() + days)
	return date.toISOString().slice(0, 10)
}

// Days from today until the date: 0 is today, negative means it already expired.
// The dates are saved at midnight (UTC), so today is counted from midnight too.
function getDaysLeft(date) {
	let today = new Date()
	today.setUTCHours(0, 0, 0, 0)
	return Math.round((new Date(date) - today) / (24 * 60 * 60 * 1000))
}

// 2 → "2 days left", 0 → "Expires today", -3 → "Expired 3 days ago"
function formatDaysLeft(days) {
	if (days < -1)
		return `Expired ${-days} days ago`
	if (days == -1)
		return 'Expired yesterday'
	if (days == 0)
		return 'Expires today'
	if (days == 1)
		return 'Expires tomorrow'
	return `${days} days left`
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
	card.querySelector('.card').addEventListener('click', () => openUrl('#recipes/' + recipe._id))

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

// Shopping list
// Unticked items first
async function loadShoppingItems() {
	let screen = document.querySelector('#shopping')
	let list = screen.querySelector('.items')
	let notice = screen.querySelector('.notice')

	let items
	try {
		items = await request('GET', '/api/shopping')
	} catch (error) {
		list.replaceChildren()
		notice.textContent = error.message
		notice.hidden = false
		return
	}

	// Cleared here so rows don't repeat
	list.replaceChildren()
	notice.textContent = 'Your shopping list is empty.'
	notice.hidden = items.length > 0

	for (let item of items)
		list.append(createShoppingRow(item))
}

// Fills one shopping row
function createShoppingRow(item) {
	let row = document.querySelector('#shopping-row').content.cloneNode(true)
	let checkbox = row.querySelector('input')

	// "2 l" or "6 units"
	let unit = item.unit
	if (unit == 'unit' && item.quantity != 1)
		unit = 'units'

	row.querySelector('.name').textContent = item.name
	row.querySelector('.amount').textContent = `${item.quantity} ${unit}`
	checkbox.checked = item.checked
	row.querySelector('.item').classList.toggle('checked', item.checked)

	checkbox.addEventListener('change', () => checkShoppingItem(item._id, checkbox))

	return row
}

// Saves the tick and reloads the list
async function checkShoppingItem(id, checkbox) {
	try {
		await request('PATCH', '/api/shopping/' + id, { checked: checkbox.checked })
	} catch (error) {
		// Undo the tick
		checkbox.checked = !checkbox.checked
		let notice = document.querySelector('#shopping .notice')
		notice.textContent = error.message
		notice.hidden = false
		return
	}

	loadShoppingItems()
}

// Adds an item to the list
async function addShoppingItem(event) {
	// Without this the form would reload the page
	event.preventDefault()

	let form = event.target
	let errorText = form.querySelector('.error')

	if (!chosenIngredient) {
		errorText.textContent = 'Choose an ingredient from the list'
		errorText.hidden = false
		return
	}

	let fields = {
		ingredientId: chosenIngredient._id,
		quantity: Number(form.elements.quantity.value),
		unit: form.elements.unit.value
	}

	try {
		await request('POST', '/api/shopping', fields)
	} catch (error) {
		errorText.textContent = error.message
		errorText.hidden = false
		return
	}

	// Ready for the next item
	resetShoppingForm()
	loadShoppingItems()
}

// Moves ticked items to the pantry
async function moveToPantry() {
	let notice = document.querySelector('#shopping .notice')

	let products
	try {
		products = await request('POST', '/api/shopping/buy')
	} catch (error) {
		// E.g. "Check the items you bought first"
		notice.textContent = error.message
		notice.hidden = false
		return
	}

	// After loading, so the message isn't hidden
	await loadShoppingItems()
	let items = products.length == 1 ? 'item' : 'items'
	notice.textContent = `${products.length} ${items} moved to your pantry.`
	notice.hidden = false
}

function resetShoppingForm() {
	let form = document.querySelector('#shopping form')
	form.reset()
	form.querySelector('.suggestions').hidden = true
	form.querySelector('.error').hidden = true
	chosenIngredient = null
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
