const http = require('http')
const crypto = require('crypto')
const mongodb = require('mongodb')
const client = new mongodb.MongoClient('mongodb://localhost:27017')
const database = client.db('shelflife')

const SESSION_DAYS = 30
const UNITS = ['unit', 'g', 'kg', 'ml', 'l']
const LOCATIONS = ['fridge', 'freezer', 'cupboard']

// Startup
async function main() {
	process.on('SIGINT', async () => {
		await client.close()
		process.exit()
	})

	await client.connect()
	console.log('Connected to MongoDB')

	// Two users can't have the same username
	await database.collection('users').createIndex({ username: 1 }, { unique: true })
	// MongoDB deletes each session by itself when its expiresAt date has passed
	await database.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })

	http.createServer(serve).listen(3000)
	console.log('Server running on http://localhost:3000')
}

async function serve(message, response) {
	try {
		if (message.method == 'OPTIONS')
			allowApp(response)
		else if (message.method == 'GET' && message.url == '/api')
			sendJson(response, 200, { status: 'ok' })
		else if (message.method == 'POST' && message.url == '/api/users')
			await createUser(message, response)
		else if (message.method == 'POST' && message.url == '/api/sessions')
			await login(message, response)
		else if (message.method == 'GET' && message.url == '/api/sessions')
			await getCurrentUser(message, response)
		else if (message.method == 'DELETE' && message.url == '/api/sessions')
			await logout(message, response)
		else if (message.method == 'GET' && message.url == '/api/products')
			await listProducts(message, response)
		else if (message.method == 'POST' && message.url == '/api/products')
			await addProduct(message, response)
		else if (message.method == 'PATCH' && message.url.startsWith('/api/products/'))
			await editProduct(message, response)
		else if (message.method == 'POST' && message.url.startsWith('/api/products/') && message.url.endsWith('/finish'))
			await finishProduct(message, response)
		else if (message.method == 'POST' && message.url.startsWith('/api/products/') && message.url.endsWith('/waste'))
			await wasteProduct(message, response)
		else if (message.method == 'GET' && message.url.startsWith('/api/ingredients'))
			await searchIngredients(message, response)
		// Must come before /api/recipes/<id>
		else if (message.method == 'GET' && message.url == '/api/recipes/suggestions')
			await suggestRecipes(message, response)
		else if (message.method == 'GET' && message.url.startsWith('/api/recipes/'))
			await getRecipe(message, response)
		else if (message.method == 'GET' && message.url == '/api/shopping')
			await listShoppingItems(message, response)
		else if (message.method == 'POST' && message.url == '/api/shopping')
			await addShoppingItem(message, response)
		else if (message.method == 'PATCH' && message.url.startsWith('/api/shopping/'))
			await checkShoppingItem(message, response)
		else if (message.method == 'POST' && message.url == '/api/shopping/buy')
			await buyShoppingItems(message, response)
		else
			sendJson(response, 404, { error: 'Not found' })
	} catch (error) {
		console.error(error)
		sendJson(response, 500, { error: 'Something went wrong on the server' })
	}
}

// Users and sessions
async function createUser(message, response) {
	let { username, password } = await readBody(message)

	if (typeof username != 'string' || username.trim().length < 3)
		return sendJson(response, 400, { error: 'Username must have at least 3 characters' })
	if (typeof password != 'string' || password.length < 6)
		return sendJson(response, 400, { error: 'Password must have at least 6 characters' })

	username = username.trim().toLowerCase()
	let users = database.collection('users')

	if (await users.findOne({ username }))
		return sendJson(response, 409, { error: 'That username is already taken' })

	let salt = crypto.randomBytes(16).toString('hex')
	let result = await users.insertOne({
		username,
		passwordHash: hashPassword(password, salt),
		salt,
		createdAt: new Date()
	})

	// Creating an account also logs the user in
	let token = await createSession(result.insertedId)
	sendJson(response, 201, { token, username })
}

async function login(message, response) {
	let { username, password } = await readBody(message)

	if (typeof username != 'string' || typeof password != 'string')
		return sendJson(response, 400, { error: 'Username and password are required' })

	let user = await database.collection('users').findOne({ username: username.trim().toLowerCase() })

	if (!user || hashPassword(password, user.salt) != user.passwordHash)
		return sendJson(response, 401, { error: 'Wrong username or password' })

	let token = await createSession(user._id)
	sendJson(response, 200, { token, username: user.username })
}

// The app calls this when it opens, to know if the saved token is still valid
async function getCurrentUser(message, response) {
	let userId = await getUserId(message)
	if (!userId)
		return sendJson(response, 401, { error: 'You need to log in' })

	let user = await database.collection('users').findOne({ _id: userId })
	sendJson(response, 200, { username: user.username })
}

async function logout(message, response) {
	let token = getToken(message)
	if (token)
		await database.collection('sessions').deleteOne({ _id: token })

	sendJson(response, 200, { loggedOut: true })
}

// The token is a long random text. The app keeps it and sends it in every request to say who is logged in.
async function createSession(userId) {
	let token = crypto.randomBytes(32).toString('hex')
	let expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000)

	await database.collection('sessions').insertOne({ _id: token, userId, expiresAt })
	return token
}

// The password itself is never saved, only its hash. The salt makes two equal passwords have different hashes.
function hashPassword(password, salt) {
	return crypto.scryptSync(password, salt, 64).toString('hex')
}

// Products
// The pantry: the products the user still has at home, the ones that expire first at the top
async function listProducts(message, response) {
	let userId = await getUserId(message)
	if (!userId)
		return sendJson(response, 401, { error: 'You need to log in' })

	let products = await database.collection('products')
		.find({ userId, status: 'active' })
		.sort({ expiresAt: 1 })
		.toArray()

	sendJson(response, 200, products)
}

// The app sends { ingredientId, quantity, unit, location } and, if the user wants, name and expiresAt ("2026-12-31")
async function addProduct(message, response) {
	let userId = await getUserId(message)
	if (!userId)
		return sendJson(response, 401, { error: 'You need to log in' })

	let fields = await readBody(message)

	// Every product is one of the ingredients, so the recipes know what the user has at home
	let ingredient = await findIngredient(fields.ingredientId)
	if (!ingredient)
		return sendJson(response, 400, { error: 'Choose an ingredient from the list' })
	if (!('quantity' in fields) || !('unit' in fields) || !('location' in fields))
		return sendJson(response, 400, { error: 'Quantity, unit and location are required' })

	let error = findProductError(fields)
	if (error)
		return sendJson(response, 400, { error })

	let product = {
		userId,
		ingredientId: ingredient._id,
		// The user can give the product their own name (e.g. "Oat milk"), if not it gets the ingredient name
		name: fields.name ? fields.name.trim() : ingredient.name,
		quantity: fields.quantity,
		unit: fields.unit,
		location: fields.location,
		// Without a date, the suggested one is today + the days the ingredient usually lasts
		expiresAt: fields.expiresAt ? new Date(fields.expiresAt) : daysFromToday(ingredient.shelfDays),
		status: 'active',
		addedAt: new Date()
	}

	let result = await database.collection('products').insertOne(product)
	product._id = result.insertedId
	sendJson(response, 201, product)
}

// The app sends only the fields that change. Using part of a product is sending a smaller quantity,
// e.g. 1 l of milk, after using 200 ml: { quantity: 0.8 }
async function editProduct(message, response) {
	let userId = await getUserId(message)
	if (!userId)
		return sendJson(response, 401, { error: 'You need to log in' })

	let productId = getIdFromUrl(message.url)
	if (!productId)
		return sendJson(response, 404, { error: 'Product not found' })

	let fields = await readBody(message)
	let error = findProductError(fields)
	if (error)
		return sendJson(response, 400, { error })

	// Only these fields can be changed, anything else that is sent is ignored
	let changes = {}
	if ('name' in fields)
		changes.name = fields.name.trim()
	if ('quantity' in fields)
		changes.quantity = fields.quantity
	if ('unit' in fields)
		changes.unit = fields.unit
	if ('location' in fields)
		changes.location = fields.location
	if ('expiresAt' in fields)
		changes.expiresAt = new Date(fields.expiresAt)

	if (Object.keys(changes).length == 0)
		return sendJson(response, 400, { error: 'Nothing to change' })

	// Searching by userId too makes sure a user can only change their own products
	let product = await database.collection('products').findOneAndUpdate(
		{ _id: productId, userId, status: 'active' },
		{ $set: changes },
		{ returnDocument: 'after' }
	)

	if (!product)
		return sendJson(response, 404, { error: 'Product not found' })

	sendJson(response, 200, product)
}

// The product ran out: it leaves the pantry and goes to the shopping list, so the user remembers to buy it again
async function finishProduct(message, response) {
	let userId = await getUserId(message)
	if (!userId)
		return sendJson(response, 401, { error: 'You need to log in' })

	let productId = getIdFromUrl(message.url)
	if (!productId)
		return sendJson(response, 404, { error: 'Product not found' })

	// The product is not deleted, only marked as finished, so it can still be counted in the statistics
	let product = await database.collection('products').findOneAndUpdate(
		{ _id: productId, userId, status: 'active' },
		{ $set: { status: 'finished' } }
	)

	if (!product)
		return sendJson(response, 404, { error: 'Product not found' })

	// The shopping item copies what it needs from the product, it does not need to know which product it came from.
	// The quantity left is usually very little (e.g. 0.2 l of milk), so the list always says to buy 1 of it.
	let shoppingItem = {
		userId,
		ingredientId: product.ingredientId,
		name: product.name,
		quantity: 1,
		unit: 'unit',
		checked: false
	}

	let result = await database.collection('shoppingItems').insertOne(shoppingItem)
	shoppingItem._id = result.insertedId
	sendJson(response, 201, shoppingItem)
}

// The product went bad and was thrown away: it leaves the pantry but does not go to the shopping list
async function wasteProduct(message, response) {
	let userId = await getUserId(message)
	if (!userId)
		return sendJson(response, 401, { error: 'You need to log in' })

	let productId = getIdFromUrl(message.url)
	if (!productId)
		return sendJson(response, 404, { error: 'Product not found' })

	// Like finished products, wasted ones are kept, so the statistics can count how much food was wasted
	let product = await database.collection('products').findOneAndUpdate(
		{ _id: productId, userId, status: 'active' },
		{ $set: { status: 'wasted' } },
		{ returnDocument: 'after' }
	)

	if (!product)
		return sendJson(response, 404, { error: 'Product not found' })

	sendJson(response, 200, product)
}

// Checks the product fields that were sent. Returns the error to show the user, or null if they are all fine.
// Fields that were not sent are not checked, so editing can send only the ones that change.
function findProductError(fields) {
	if ('name' in fields && (typeof fields.name != 'string' || fields.name.trim() == ''))
		return 'Name cannot be empty'
	if ('quantity' in fields && (typeof fields.quantity != 'number' || fields.quantity <= 0))
		return 'Quantity must be a number above 0'
	if ('unit' in fields && !UNITS.includes(fields.unit))
		return `Unit must be one of: ${UNITS.join(', ')}`
	if ('location' in fields && !LOCATIONS.includes(fields.location))
		return `Location must be one of: ${LOCATIONS.join(', ')}`
	if ('expiresAt' in fields && (typeof fields.expiresAt != 'string' || isNaN(new Date(fields.expiresAt))))
		return 'Expiry date is not valid'

	return null
}

// Returns the ingredient with that _id, or null if the id is missing or does not exist
async function findIngredient(ingredientId) {
	if (!mongodb.ObjectId.isValid(ingredientId))
		return null

	return await database.collection('ingredients').findOne({ _id: new mongodb.ObjectId(ingredientId) })
}

// Ingredients
// The autocomplete of the product form: the app sends what the user typed, e.g. /api/ingredients?search=mil
// and gets the ingredients that have that text in their name (Milk, Almond milk...), in alphabetical order
async function searchIngredients(message, response) {
	let userId = await getUserId(message)
	if (!userId)
		return sendJson(response, 401, { error: 'You need to log in' })

	let url = new URL(message.url, 'http://localhost')
	let search = (url.searchParams.get('search') || '').trim().toLowerCase()

	// Nothing typed yet, so there is nothing to suggest
	if (search == '')
		return sendJson(response, 200, [])

	let ingredients = await database.collection('ingredients')
		.find()
		.sort({ name: 1 })
		.toArray()

	let matchingIngredients = ingredients.filter(ingredient => ingredient.name.toLowerCase().includes(search))

	// The list under the input only has room for a few suggestions
	sendJson(response, 200, matchingIngredients.slice(0, 10))
}

// Recipes
// Recipes that use the user's products, the most urgent first
async function suggestRecipes(message, response) {
	let userId = await getUserId(message)
	if (!userId)
		return sendJson(response, 401, { error: 'You need to log in' })

	// Sorted by expiry date, so the first one is the most urgent
	let products = await database.collection('products')
		.find({ userId, status: 'active' })
		.sort({ expiresAt: 1 })
		.toArray()

	let recipes = await database.collection('recipes').find().toArray()

	let suggestions = []
	for (let recipe of recipes) {
		// The user's products that this recipe uses
		let usedProducts = products.filter(product =>
			recipe.ingredients.some(ingredient => ingredient.ingredientId.equals(product.ingredientId))
		)

		// Skip recipes that use none of them
		if (usedProducts.length == 0)
			continue

		suggestions.push({
			_id: recipe._id,
			title: recipe.title,
			minutes: recipe.minutes,
			servings: recipe.servings,
			usedProducts: usedProducts.map(product => ({ _id: product._id, name: product.name, expiresAt: product.expiresAt })),
			soonestExpiresAt: usedProducts[0].expiresAt
		})
	}

	// Most urgent first, then the one that uses more products
	suggestions.sort((first, second) => {
		if (first.soonestExpiresAt - second.soonestExpiresAt != 0)
			return first.soonestExpiresAt - second.soonestExpiresAt
		return second.usedProducts.length - first.usedProducts.length
	})

	sendJson(response, 200, suggestions)
}

// The full recipe, loaded when the user opens it, with the ingredient names and which ones are at home
async function getRecipe(message, response) {
	let userId = await getUserId(message)
	if (!userId)
		return sendJson(response, 401, { error: 'You need to log in' })

	let recipeId = getIdFromUrl(message.url)
	if (!recipeId)
		return sendJson(response, 404, { error: 'Recipe not found' })

	let recipe = await database.collection('recipes').findOne({ _id: recipeId })
	if (!recipe)
		return sendJson(response, 404, { error: 'Recipe not found' })

	let ingredientIds = recipe.ingredients.map(ingredient => ingredient.ingredientId)
	let ingredients = await database.collection('ingredients').find({ _id: { $in: ingredientIds } }).toArray()
	let products = await database.collection('products').find({ userId, status: 'active' }).toArray()

	recipe.ingredients = recipe.ingredients.map(recipeIngredient => {
		let ingredient = ingredients.find(ingredient => ingredient._id.equals(recipeIngredient.ingredientId))
		return {
			ingredientId: recipeIngredient.ingredientId,
			name: ingredient ? ingredient.name : 'Unknown ingredient',
			amount: recipeIngredient.amount,
			unit: recipeIngredient.unit,
			atHome: products.some(product => product.ingredientId.equals(recipeIngredient.ingredientId))
		}
	})

	sendJson(response, 200, recipe)
}

// Shopping list
// Items to buy first, in alphabetical order
async function listShoppingItems(message, response) {
	let userId = await getUserId(message)
	if (!userId)
		return sendJson(response, 401, { error: 'You need to log in' })

	let shoppingItems = await database.collection('shoppingItems')
		.find({ userId })
		.sort({ checked: 1, name: 1 })
		.toArray()

	sendJson(response, 200, shoppingItems)
}

// The app sends { ingredientId } and, optionally, name, quantity and unit
async function addShoppingItem(message, response) {
	let userId = await getUserId(message)
	if (!userId)
		return sendJson(response, 401, { error: 'You need to log in' })

	let fields = await readBody(message)

	// Every item is an ingredient, so it can go to the pantry later
	let ingredient = await findIngredient(fields.ingredientId)
	if (!ingredient)
		return sendJson(response, 400, { error: 'Choose an ingredient from the list' })

	// Same rules as products
	let error = findProductError(fields)
	if (error)
		return sendJson(response, 400, { error })

	let shoppingItem = {
		userId,
		ingredientId: ingredient._id,
		name: fields.name ? fields.name.trim() : ingredient.name,
		// 1 unit by default
		quantity: fields.quantity || 1,
		unit: fields.unit || 'unit',
		checked: false
	}

	let result = await database.collection('shoppingItems').insertOne(shoppingItem)
	shoppingItem._id = result.insertedId
	sendJson(response, 201, shoppingItem)
}

// The app sends { checked: true } or { checked: false }
async function checkShoppingItem(message, response) {
	let userId = await getUserId(message)
	if (!userId)
		return sendJson(response, 401, { error: 'You need to log in' })

	let shoppingItemId = getIdFromUrl(message.url)
	if (!shoppingItemId)
		return sendJson(response, 404, { error: 'Shopping item not found' })

	let { checked } = await readBody(message)
	if (typeof checked != 'boolean')
		return sendJson(response, 400, { error: 'Checked must be true or false' })

	// userId too, so users only change their own items
	let shoppingItem = await database.collection('shoppingItems').findOneAndUpdate(
		{ _id: shoppingItemId, userId },
		{ $set: { checked } },
		{ returnDocument: 'after' }
	)

	if (!shoppingItem)
		return sendJson(response, 404, { error: 'Shopping item not found' })

	sendJson(response, 200, shoppingItem)
}

// Checked items go to the pantry and leave the list
async function buyShoppingItems(message, response) {
	let userId = await getUserId(message)
	if (!userId)
		return sendJson(response, 401, { error: 'You need to log in' })

	let checkedItems = await database.collection('shoppingItems').find({ userId, checked: true }).toArray()
	if (checkedItems.length == 0)
		return sendJson(response, 400, { error: 'Check the items you bought first' })

	let products = []
	for (let shoppingItem of checkedItems) {
		let ingredient = await database.collection('ingredients').findOne({ _id: shoppingItem.ingredientId })

		let product = {
			userId,
			ingredientId: shoppingItem.ingredientId,
			name: shoppingItem.name,
			quantity: shoppingItem.quantity,
			unit: shoppingItem.unit,
			// Can be changed later
			location: 'cupboard',
			// Today + the days the ingredient usually lasts, or 7 if the ingredient no longer exists
			expiresAt: daysFromToday(ingredient ? ingredient.shelfDays : 7),
			status: 'active',
			addedAt: new Date()
		}

		let result = await database.collection('products').insertOne(product)
		product._id = result.insertedId
		products.push(product)
	}

	let checkedItemIds = checkedItems.map(shoppingItem => shoppingItem._id)
	await database.collection('shoppingItems').deleteMany({ _id: { $in: checkedItemIds }, userId })

	sendJson(response, 201, products)
}

// Helpers
// The date of today plus some days, at midnight (UTC), the same way as dates sent by the app ("2026-12-31")
function daysFromToday(days) {
	let date = new Date()
	date.setUTCHours(0, 0, 0, 0)
	date.setUTCDate(date.getUTCDate() + days)
	return date
}

// Returns the id in a url like /api/products/<id> or /api/products/<id>/finish as a MongoDB ObjectId,
// or null if it is not valid. Splitting the url by "/" gives ['', 'api', 'products', '<id>', ...], so the id is at position 3.
function getIdFromUrl(url) {
	let id = url.split('/')[3]
	return mongodb.ObjectId.isValid(id) ? new mongodb.ObjectId(id) : null
}

// Returns the _id of the logged in user, or null if the token is missing, wrong or expired.
// Every route that only works for a logged in user starts with:
//   let userId = await getUserId(message)
//   if (!userId) return sendJson(response, 401, { error: 'You need to log in' })
async function getUserId(message) {
	let token = getToken(message)
	if (!token)
		return null

	let session = await database.collection('sessions').findOne({ _id: token, expiresAt: { $gt: new Date() } })
	return session ? session.userId : null
}

// The app sends the token in the header "Authorization: Bearer <token>"
function getToken(message) {
	let header = message.headers['authorization'] || ''
	return header.startsWith('Bearer ') ? header.slice(7) : null
}

// Reads the JSON sent in the body of a POST/PATCH request. Returns {} if there is none or it is invalid.
function readBody(message) {
	return new Promise(resolve => {
		let body = ''
		message.on('data', chunk => body += chunk)
		message.on('end', () => {
			try {
				resolve(JSON.parse(body) || {})
			} catch {
				resolve({})
			}
		})
	})
}

// "Access-Control-Allow-Origin: *" lets the app read the answer, even though its page is not from this server (CORS)
function sendJson(response, statusCode, data) {
	response.writeHead(statusCode, {
		'Content-Type': 'application/json',
		'Access-Control-Allow-Origin': '*'
	})
	response.end(JSON.stringify(data))
}

// Before a POST, PATCH or DELETE, or a request with a token, the app's browser first sends an OPTIONS request
// to ask if it may send it. This answers which methods and headers the app is allowed to use.
function allowApp(response) {
	response.writeHead(204, {
		'Access-Control-Allow-Origin': '*',
		'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE',
		'Access-Control-Allow-Headers': 'Content-Type, Authorization'
	})
	response.end()
}

main()
