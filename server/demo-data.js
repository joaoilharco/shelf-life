const mongodb = require('mongodb')
const client = new mongodb.MongoClient('mongodb://localhost:27017')
const database = client.db('shelflife')

// Fills the database with demo ingredients and recipes.
// Running it again deletes the old ones first, so it always ends with the same data.
async function main() {
	try {
		await client.connect()
		console.log('Connected to MongoDB')

		await database.collection('ingredients').deleteMany({})
		await database.collection('recipes').deleteMany({})

		let ingredientIds = await insertIngredients()
		await insertRecipes(ingredientIds)

		console.log(`Inserted ${ingredients.length} ingredients and ${recipes.length} recipes`)
	} finally {
		await client.close()
	}
}

// Returns an object that gives the _id of each ingredient by its name, e.g. ingredientIds['Milk']
async function insertIngredients() {
	let result = await database.collection('ingredients').insertMany(ingredients)

	let ingredientIds = {}
	for (let index = 0; index < ingredients.length; index++)
		ingredientIds[ingredients[index].name] = result.insertedIds[index]

	return ingredientIds
}

// In the data below, recipes use ingredient names. In the database they are saved with the ingredient _id.
async function insertRecipes(ingredientIds) {
	let recipesToInsert = recipes.map(recipe => ({
		title: recipe.title,
		minutes: recipe.minutes,
		servings: recipe.servings,
		steps: recipe.steps,
		ingredients: recipe.ingredients.map(ingredient => {
			if (!ingredientIds[ingredient.name])
				throw new Error(`Recipe "${recipe.title}" uses unknown ingredient "${ingredient.name}"`)

			return {
				ingredientId: ingredientIds[ingredient.name],
				amount: ingredient.amount,
				unit: ingredient.unit
			}
		})
	}))

	await database.collection('recipes').insertMany(recipesToInsert)
}

// Data
// shelfDays = how many days the ingredient usually lasts after being bought
const ingredients = [
	{ name: 'Milk', category: 'dairy', shelfDays: 7 },
	{ name: 'Eggs', category: 'dairy', shelfDays: 21 },
	{ name: 'Butter', category: 'dairy', shelfDays: 30 },
	{ name: 'Cheese', category: 'dairy', shelfDays: 21 },
	{ name: 'Yogurt', category: 'dairy', shelfDays: 14 },
	{ name: 'Cream', category: 'dairy', shelfDays: 10 },

	{ name: 'Chicken breast', category: 'meat and fish', shelfDays: 2 },
	{ name: 'Ground beef', category: 'meat and fish', shelfDays: 2 },
	{ name: 'Bacon', category: 'meat and fish', shelfDays: 7 },
	{ name: 'Ham', category: 'meat and fish', shelfDays: 5 },
	{ name: 'Salmon', category: 'meat and fish', shelfDays: 2 },
	{ name: 'Canned tuna', category: 'meat and fish', shelfDays: 365 },

	{ name: 'Tomato', category: 'vegetables', shelfDays: 7 },
	{ name: 'Onion', category: 'vegetables', shelfDays: 30 },
	{ name: 'Garlic', category: 'vegetables', shelfDays: 60 },
	{ name: 'Potato', category: 'vegetables', shelfDays: 30 },
	{ name: 'Carrot', category: 'vegetables', shelfDays: 21 },
	{ name: 'Bell pepper', category: 'vegetables', shelfDays: 7 },
	{ name: 'Zucchini', category: 'vegetables', shelfDays: 7 },
	{ name: 'Spinach', category: 'vegetables', shelfDays: 5 },
	{ name: 'Lettuce', category: 'vegetables', shelfDays: 5 },
	{ name: 'Mushrooms', category: 'vegetables', shelfDays: 5 },
	{ name: 'Broccoli', category: 'vegetables', shelfDays: 5 },
	{ name: 'Cucumber', category: 'vegetables', shelfDays: 7 },

	{ name: 'Lemon', category: 'fruit', shelfDays: 21 },
	{ name: 'Banana', category: 'fruit', shelfDays: 5 },
	{ name: 'Apple', category: 'fruit', shelfDays: 21 },
	{ name: 'Strawberries', category: 'fruit', shelfDays: 3 },

	{ name: 'Bread', category: 'grains', shelfDays: 4 },
	{ name: 'Rice', category: 'grains', shelfDays: 365 },
	{ name: 'Pasta', category: 'grains', shelfDays: 365 },
	{ name: 'Flour', category: 'grains', shelfDays: 180 },
	{ name: 'Oats', category: 'grains', shelfDays: 180 },
	{ name: 'Tortillas', category: 'grains', shelfDays: 14 },

	{ name: 'Olive oil', category: 'pantry', shelfDays: 365 },
	{ name: 'Sugar', category: 'pantry', shelfDays: 730 },
	{ name: 'Canned chickpeas', category: 'pantry', shelfDays: 365 },
	{ name: 'Canned tomatoes', category: 'pantry', shelfDays: 365 },
	{ name: 'Honey', category: 'pantry', shelfDays: 730 },
	{ name: 'Frozen peas', category: 'pantry', shelfDays: 180 }
]

const recipes = [
	{
		title: 'Scrambled Eggs',
		minutes: 10,
		servings: 1,
		steps: [
			'Beat the eggs with the milk and a pinch of salt.',
			'Melt the butter in a pan over low heat.',
			'Add the eggs and stir slowly until they are just set.'
		],
		ingredients: [
			{ name: 'Eggs', amount: 3, unit: 'unit' },
			{ name: 'Butter', amount: 10, unit: 'g' },
			{ name: 'Milk', amount: 30, unit: 'ml' }
		]
	},
	{
		title: 'Tomato Pasta',
		minutes: 25,
		servings: 2,
		steps: [
			'Cook the pasta in salted boiling water.',
			'Fry the chopped onion and garlic in olive oil until soft.',
			'Add the canned tomatoes and let it simmer for 10 minutes.',
			'Mix the sauce with the drained pasta.'
		],
		ingredients: [
			{ name: 'Pasta', amount: 200, unit: 'g' },
			{ name: 'Canned tomatoes', amount: 400, unit: 'g' },
			{ name: 'Onion', amount: 1, unit: 'unit' },
			{ name: 'Garlic', amount: 2, unit: 'unit' },
			{ name: 'Olive oil', amount: 20, unit: 'ml' }
		]
	},
	{
		title: 'Chicken and Rice',
		minutes: 40,
		servings: 3,
		steps: [
			'Cut the chicken into pieces and brown it in a pot.',
			'Add the chopped onion and garlic and cook for 3 minutes.',
			'Add the rice and twice its volume in water.',
			'Add the peas after 10 minutes and cook until the rice is done.'
		],
		ingredients: [
			{ name: 'Chicken breast', amount: 300, unit: 'g' },
			{ name: 'Rice', amount: 200, unit: 'g' },
			{ name: 'Onion', amount: 1, unit: 'unit' },
			{ name: 'Garlic', amount: 2, unit: 'unit' },
			{ name: 'Frozen peas', amount: 100, unit: 'g' }
		]
	},
	{
		title: 'Spinach Omelette',
		minutes: 15,
		servings: 1,
		steps: [
			'Beat the eggs with a pinch of salt.',
			'Wilt the spinach in a pan with the butter.',
			'Pour the eggs over the spinach and add the grated cheese.',
			'Fold the omelette in half when the bottom is set.'
		],
		ingredients: [
			{ name: 'Eggs', amount: 3, unit: 'unit' },
			{ name: 'Spinach', amount: 50, unit: 'g' },
			{ name: 'Cheese', amount: 30, unit: 'g' },
			{ name: 'Butter', amount: 10, unit: 'g' }
		]
	},
	{
		title: 'Banana Pancakes',
		minutes: 20,
		servings: 2,
		steps: [
			'Mash the bananas with a fork.',
			'Mix in the eggs, the milk and the flour until smooth.',
			'Cook small portions in a hot pan, 2 minutes on each side.'
		],
		ingredients: [
			{ name: 'Banana', amount: 2, unit: 'unit' },
			{ name: 'Eggs', amount: 2, unit: 'unit' },
			{ name: 'Flour', amount: 100, unit: 'g' },
			{ name: 'Milk', amount: 150, unit: 'ml' }
		]
	},
	{
		title: 'Greek Salad',
		minutes: 10,
		servings: 2,
		steps: [
			'Cut the tomatoes, the cucumber and the onion into pieces.',
			'Add the cheese in cubes.',
			'Season with olive oil and salt.'
		],
		ingredients: [
			{ name: 'Tomato', amount: 2, unit: 'unit' },
			{ name: 'Cucumber', amount: 1, unit: 'unit' },
			{ name: 'Onion', amount: 1, unit: 'unit' },
			{ name: 'Cheese', amount: 100, unit: 'g' },
			{ name: 'Olive oil', amount: 20, unit: 'ml' }
		]
	},
	{
		title: 'Mushroom Risotto',
		minutes: 40,
		servings: 3,
		steps: [
			'Fry the chopped onion and the sliced mushrooms in half of the butter.',
			'Add the rice and stir for 1 minute.',
			'Add hot water little by little, stirring, for about 20 minutes.',
			'Finish with the rest of the butter and the grated cheese.'
		],
		ingredients: [
			{ name: 'Rice', amount: 250, unit: 'g' },
			{ name: 'Mushrooms', amount: 200, unit: 'g' },
			{ name: 'Onion', amount: 1, unit: 'unit' },
			{ name: 'Butter', amount: 30, unit: 'g' },
			{ name: 'Cheese', amount: 40, unit: 'g' }
		]
	},
	{
		title: 'Spaghetti Bolognese',
		minutes: 50,
		servings: 4,
		steps: [
			'Fry the chopped onion, carrot and garlic until soft.',
			'Add the ground beef and cook until brown.',
			'Add the canned tomatoes and let it simmer for 30 minutes.',
			'Serve over the cooked pasta.'
		],
		ingredients: [
			{ name: 'Pasta', amount: 250, unit: 'g' },
			{ name: 'Ground beef', amount: 300, unit: 'g' },
			{ name: 'Canned tomatoes', amount: 400, unit: 'g' },
			{ name: 'Onion', amount: 1, unit: 'unit' },
			{ name: 'Carrot', amount: 1, unit: 'unit' },
			{ name: 'Garlic', amount: 2, unit: 'unit' }
		]
	},
	{
		title: 'Salmon with Potatoes',
		minutes: 35,
		servings: 2,
		steps: [
			'Cut the potatoes into cubes and roast them with olive oil for 20 minutes.',
			'Place the salmon on top with garlic and lemon slices.',
			'Roast for another 12 minutes.'
		],
		ingredients: [
			{ name: 'Salmon', amount: 300, unit: 'g' },
			{ name: 'Potato', amount: 500, unit: 'g' },
			{ name: 'Lemon', amount: 1, unit: 'unit' },
			{ name: 'Olive oil', amount: 20, unit: 'ml' },
			{ name: 'Garlic', amount: 2, unit: 'unit' }
		]
	},
	{
		title: 'Vegetable Stir Fry',
		minutes: 25,
		servings: 2,
		steps: [
			'Cook the rice.',
			'Cut the broccoli, carrots and pepper into small pieces.',
			'Stir fry the vegetables with the garlic over high heat for 6 minutes.',
			'Serve with the rice.'
		],
		ingredients: [
			{ name: 'Broccoli', amount: 200, unit: 'g' },
			{ name: 'Carrot', amount: 2, unit: 'unit' },
			{ name: 'Bell pepper', amount: 1, unit: 'unit' },
			{ name: 'Rice', amount: 200, unit: 'g' },
			{ name: 'Garlic', amount: 2, unit: 'unit' }
		]
	},
	{
		title: 'Chickpea Curry',
		minutes: 35,
		servings: 3,
		steps: [
			'Fry the chopped onion and garlic with curry spices.',
			'Add the canned tomatoes and the drained chickpeas.',
			'Let it simmer for 15 minutes and stir in the cream.',
			'Serve with the cooked rice.'
		],
		ingredients: [
			{ name: 'Canned chickpeas', amount: 400, unit: 'g' },
			{ name: 'Canned tomatoes', amount: 400, unit: 'g' },
			{ name: 'Onion', amount: 1, unit: 'unit' },
			{ name: 'Garlic', amount: 3, unit: 'unit' },
			{ name: 'Cream', amount: 100, unit: 'ml' },
			{ name: 'Rice', amount: 200, unit: 'g' }
		]
	},
	{
		title: 'Potato Soup',
		minutes: 40,
		servings: 4,
		steps: [
			'Fry the chopped onion in olive oil.',
			'Add the potatoes and carrots in pieces and cover with water.',
			'Boil for 25 minutes, add the milk and blend until smooth.'
		],
		ingredients: [
			{ name: 'Potato', amount: 600, unit: 'g' },
			{ name: 'Onion', amount: 1, unit: 'unit' },
			{ name: 'Carrot', amount: 2, unit: 'unit' },
			{ name: 'Olive oil', amount: 20, unit: 'ml' },
			{ name: 'Milk', amount: 200, unit: 'ml' }
		]
	},
	{
		title: 'Ham and Cheese Toast',
		minutes: 10,
		servings: 2,
		steps: [
			'Butter the slices of bread on the outside.',
			'Fill them with ham and cheese.',
			'Toast in a pan until golden on both sides.'
		],
		ingredients: [
			{ name: 'Bread', amount: 4, unit: 'slice' },
			{ name: 'Ham', amount: 100, unit: 'g' },
			{ name: 'Cheese', amount: 60, unit: 'g' },
			{ name: 'Butter', amount: 15, unit: 'g' }
		]
	},
	{
		title: 'Tuna Pasta Salad',
		minutes: 20,
		servings: 2,
		steps: [
			'Cook the pasta and let it cool.',
			'Cut the tomatoes and the cucumber into pieces.',
			'Mix everything with the drained tuna and the olive oil.'
		],
		ingredients: [
			{ name: 'Pasta', amount: 200, unit: 'g' },
			{ name: 'Canned tuna', amount: 160, unit: 'g' },
			{ name: 'Tomato', amount: 2, unit: 'unit' },
			{ name: 'Cucumber', amount: 1, unit: 'unit' },
			{ name: 'Olive oil', amount: 20, unit: 'ml' }
		]
	},
	{
		title: 'Overnight Oats',
		minutes: 5,
		servings: 1,
		steps: [
			'Mix the oats with the milk and the yogurt in a jar.',
			'Leave it in the fridge overnight.',
			'Top with strawberries and honey before eating.'
		],
		ingredients: [
			{ name: 'Oats', amount: 80, unit: 'g' },
			{ name: 'Milk', amount: 200, unit: 'ml' },
			{ name: 'Yogurt', amount: 100, unit: 'g' },
			{ name: 'Strawberries', amount: 100, unit: 'g' },
			{ name: 'Honey', amount: 15, unit: 'g' }
		]
	},
	{
		title: 'Chicken Wraps',
		minutes: 25,
		servings: 2,
		steps: [
			'Cut the chicken into strips and cook it in a pan.',
			'Warm the tortillas.',
			'Fill them with chicken, lettuce, tomato and a spoon of yogurt.'
		],
		ingredients: [
			{ name: 'Tortillas', amount: 4, unit: 'unit' },
			{ name: 'Chicken breast', amount: 300, unit: 'g' },
			{ name: 'Lettuce', amount: 100, unit: 'g' },
			{ name: 'Tomato', amount: 2, unit: 'unit' },
			{ name: 'Yogurt', amount: 100, unit: 'g' }
		]
	},
	{
		title: 'Carbonara',
		minutes: 25,
		servings: 2,
		steps: [
			'Cook the pasta.',
			'Fry the bacon until crispy.',
			'Beat the eggs with the grated cheese.',
			'Off the heat, mix the pasta with the bacon and the egg mixture.'
		],
		ingredients: [
			{ name: 'Pasta', amount: 250, unit: 'g' },
			{ name: 'Bacon', amount: 150, unit: 'g' },
			{ name: 'Eggs', amount: 3, unit: 'unit' },
			{ name: 'Cheese', amount: 60, unit: 'g' }
		]
	},
	{
		title: 'Zucchini Fritters',
		minutes: 30,
		servings: 3,
		steps: [
			'Grate the zucchini and squeeze out the water.',
			'Mix with the eggs, flour, cheese and chopped garlic.',
			'Fry spoonfuls of the mixture until golden on both sides.'
		],
		ingredients: [
			{ name: 'Zucchini', amount: 2, unit: 'unit' },
			{ name: 'Eggs', amount: 2, unit: 'unit' },
			{ name: 'Flour', amount: 60, unit: 'g' },
			{ name: 'Cheese', amount: 40, unit: 'g' },
			{ name: 'Garlic', amount: 1, unit: 'unit' }
		]
	},
	{
		title: 'Apple Crumble',
		minutes: 45,
		servings: 4,
		steps: [
			'Cut the apples into pieces and put them in a baking dish.',
			'Rub the flour, butter, sugar and oats together with your fingers.',
			'Cover the apples with the mixture and bake for 30 minutes.'
		],
		ingredients: [
			{ name: 'Apple', amount: 4, unit: 'unit' },
			{ name: 'Flour', amount: 150, unit: 'g' },
			{ name: 'Butter', amount: 100, unit: 'g' },
			{ name: 'Sugar', amount: 100, unit: 'g' },
			{ name: 'Oats', amount: 50, unit: 'g' }
		]
	},
	{
		title: 'Beef Burgers',
		minutes: 30,
		servings: 4,
		steps: [
			'Mix the ground beef with the chopped onion and the egg.',
			'Shape 4 burgers and cook them for 4 minutes on each side.',
			'Serve on toasted bread with lettuce and tomato.'
		],
		ingredients: [
			{ name: 'Ground beef', amount: 500, unit: 'g' },
			{ name: 'Onion', amount: 1, unit: 'unit' },
			{ name: 'Eggs', amount: 1, unit: 'unit' },
			{ name: 'Bread', amount: 4, unit: 'slice' },
			{ name: 'Lettuce', amount: 50, unit: 'g' },
			{ name: 'Tomato', amount: 1, unit: 'unit' }
		]
	},
	{
		title: 'Broccoli Cheese Bake',
		minutes: 40,
		servings: 3,
		steps: [
			'Boil the broccoli for 4 minutes.',
			'Make a sauce with the butter, flour and milk, then add half of the cheese.',
			'Pour the sauce over the broccoli, top with the rest of the cheese and bake for 20 minutes.'
		],
		ingredients: [
			{ name: 'Broccoli', amount: 400, unit: 'g' },
			{ name: 'Cheese', amount: 100, unit: 'g' },
			{ name: 'Milk', amount: 300, unit: 'ml' },
			{ name: 'Butter', amount: 30, unit: 'g' },
			{ name: 'Flour', amount: 30, unit: 'g' }
		]
	},
	{
		title: 'Fried Rice',
		minutes: 25,
		servings: 3,
		steps: [
			'Cook the rice, ideally the day before.',
			'Fry the diced carrot and ham, then add the peas.',
			'Push everything aside, scramble the eggs and mix in the rice.'
		],
		ingredients: [
			{ name: 'Rice', amount: 250, unit: 'g' },
			{ name: 'Eggs', amount: 2, unit: 'unit' },
			{ name: 'Frozen peas', amount: 100, unit: 'g' },
			{ name: 'Carrot', amount: 1, unit: 'unit' },
			{ name: 'Ham', amount: 100, unit: 'g' }
		]
	},
	{
		title: 'Strawberry Smoothie',
		minutes: 5,
		servings: 2,
		steps: [
			'Put all the ingredients in a blender.',
			'Blend until smooth and serve cold.'
		],
		ingredients: [
			{ name: 'Strawberries', amount: 200, unit: 'g' },
			{ name: 'Banana', amount: 1, unit: 'unit' },
			{ name: 'Yogurt', amount: 150, unit: 'g' },
			{ name: 'Milk', amount: 200, unit: 'ml' },
			{ name: 'Honey', amount: 10, unit: 'g' }
		]
	},
	{
		title: 'Lemon Chicken',
		minutes: 45,
		servings: 3,
		steps: [
			'Season the chicken with lemon juice, garlic and olive oil.',
			'Place it in a baking dish with the potatoes cut into wedges.',
			'Bake for 35 minutes.'
		],
		ingredients: [
			{ name: 'Chicken breast', amount: 400, unit: 'g' },
			{ name: 'Lemon', amount: 1, unit: 'unit' },
			{ name: 'Garlic', amount: 3, unit: 'unit' },
			{ name: 'Olive oil', amount: 30, unit: 'ml' },
			{ name: 'Potato', amount: 500, unit: 'g' }
		]
	},
	{
		title: 'Stuffed Peppers',
		minutes: 55,
		servings: 4,
		steps: [
			'Cut the tops off the peppers and remove the seeds.',
			'Cook the ground beef with the canned tomatoes and mix in the cooked rice.',
			'Fill the peppers, top with cheese and bake for 30 minutes.'
		],
		ingredients: [
			{ name: 'Bell pepper', amount: 4, unit: 'unit' },
			{ name: 'Ground beef', amount: 300, unit: 'g' },
			{ name: 'Rice', amount: 100, unit: 'g' },
			{ name: 'Canned tomatoes', amount: 200, unit: 'g' },
			{ name: 'Cheese', amount: 50, unit: 'g' }
		]
	}
]

main()
