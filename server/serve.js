const http = require('http')
const mongodb = require('mongodb')
const client = new mongodb.MongoClient('mongodb://localhost:27017')
const database = client.db('shelflife')

// Startup
async function main() {
	process.on('SIGINT', async () => {
		await client.close()
		process.exit()
	})

	await client.connect()
	console.log('Connected to MongoDB')

	http.createServer(serve).listen(3000)
	console.log('Server running on http://localhost:3000')
}

async function serve(message, response) {
	if (message.method == 'GET' && message.url == '/api') {
		sendJson(response, 200, { status: 'ok' })
	} else {
		sendJson(response, 404, { error: 'Not found' })
	}
}

// Helpers
function sendJson(response, statusCode, data) {
	response.writeHead(statusCode, { 'Content-Type': 'application/json' })
	response.end(JSON.stringify(data))
}

main()
