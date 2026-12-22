# Shelf Life

A desktop app to fight food waste at home. You register the products in your pantry with their expiry date, the app sorts them by what goes bad first, suggests recipes that use them and moves finished products to a shopping list.

![Pantry screen, with the products sorted by expiry date](images/pantry.png)

Built with Electron (client), Node.js native `http` (server) and MongoDB. No other libraries are used.

## Features

- User accounts: each user only sees their own pantry and shopping list
- Pantry sorted by expiry date, with a colour that shows how urgent each product is
- Ingredient autocomplete and a suggested expiry date when adding a product
- Recipe suggestions, starting with the ones that use what expires first
- Shopping list: finished products are added to it, and bought items go back to the pantry

![Recipes screen, with the suggested recipes](images/recipes.png)

![Shopping list screen](images/shopping-list.png)

## Project structure

- `/client` - Electron app
- `/server` - Node.js server (`serve.js`) and the script that fills the database with demo data (`demo-data.js`)
- `/images` - Images of this README

## Run the app

The app connects automatically to the live server. You need [Node.js](https://nodejs.org) (20.19 or newer), [pnpm](https://pnpm.io) and to be on the DEI network or the UC VPN.

```bash
git clone https://github.com/joaoilharco/shelf-life.git
cd shelf-life/client
pnpm install
pnpm start
```

Then create an account in the first screen.

## Run the database and the server locally

You also need [MongoDB](https://www.mongodb.com/try/download/community).

1. Start MongoDB on its default port, 27017. If it was installed as a service it is already running. If not, create an empty folder for the data and run:

   ```bash
   mongod --port 27017 --dbpath <data_folder>
   ```

2. In another terminal, go to the project folder, install the server and fill the database with the demo ingredients and recipes. Only run `demo-data.js` once, because it replaces the ingredients that the saved products use:

   ```bash
   cd server
   pnpm install
   node demo-data.js
   ```

3. Start the server:

   ```bash
   pnpm start
   ```

4. Open http://localhost:3000/api. It should show `{"status":"ok"}`.

5. To make the app use this server, change `SERVER` at the top of `client/app.js` to `http://localhost:3000`.

## Live server

http://web-dev-grupo13.dei.uc.pt:3000/api (only on the DEI network or the UC VPN)

## API

Requests and responses are in JSON. The routes marked with "Yes" need the token received at login, sent in the `Authorization` header as `Bearer <token>`. Errors are sent as `{ "error": "..." }`.

| Method | Route | Login | What it does |
| --- | --- | --- | --- |
| GET | `/api` | No | Checks that the server is running |
| POST | `/api/users` | No | Creates an account and logs in. Body: `username`, `password` |
| POST | `/api/sessions` | No | Logs in and returns a token. Body: `username`, `password` |
| GET | `/api/sessions` | Yes | Returns the username of the logged in user |
| DELETE | `/api/sessions` | Yes | Logs out |
| GET | `/api/products` | Yes | Lists the products in the pantry, the ones that expire first at the top |
| POST | `/api/products` | Yes | Adds a product. Body: `ingredientId`, `quantity`, `unit`, `location` and, optionally, `name`, `expiresAt` |
| PATCH | `/api/products/:id` | Yes | Changes a product. Body: only the fields that change |
| POST | `/api/products/:id/finish` | Yes | Marks a product as finished and adds it to the shopping list |
| POST | `/api/products/:id/waste` | Yes | Marks a product as wasted |
| GET | `/api/ingredients?search=milk` | Yes | Searches the ingredients by name (10 results at most) |
| GET | `/api/recipes/suggestions` | Yes | Lists the recipes that use products in the pantry, the most urgent first |
| GET | `/api/recipes/:id` | Yes | Returns a recipe and says which ingredients are at home |
| GET | `/api/shopping` | Yes | Lists the shopping items |
| POST | `/api/shopping` | Yes | Adds a shopping item. Body: `ingredientId` and, optionally, `name`, `quantity`, `unit` |
| PATCH | `/api/shopping/:id` | Yes | Ticks or unticks an item. Body: `checked` |
| POST | `/api/shopping/buy` | Yes | Moves the ticked items to the pantry |

## Who did what

| Part | João Ilharco | Gabriel Duarte |
| --- | --- | --- |
| Server | HTTP server and MongoDB connection, user accounts and sessions, products (list, add, edit, finish, waste) | Ingredient search, recipe suggestions and details, shopping list |
| App | Electron window, navigation, login screen, pantry screen, visual finish | Recipes screen, shopping list screen |
| Other | Demo data script, server setup on the VM, README | |
