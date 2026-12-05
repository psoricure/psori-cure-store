// Product catalogue. Same fields as the database table (see supabase-schema.sql).
// stock: null = not confirmed yet. Set a number only when the real quantity is known.
const PRODUCTS = [
{id:"naval-oil",name:"Naval Oil",price:550,currency:"PKR",category:"Oil",image:"naval-oil.jpg",stock:null,
description:"PSORI CURE Naval Oil is specially formulated for psoriasis-prone skin. It helps moisturize and nourish dry, rough skin while supporting softness and a healthier-looking appearance. Its convenient dropper bottle allows easy and targeted application, making it a simple addition to your daily skincare routine.",
ingredients:["100% Pure Coconut Oil","Almonds","Olive"],
howTo:null,howToNote:"Usage instructions will be added once they are confirmed by the manufacturer. Please message us on WhatsApp if you have questions.",
precautions:"Consult a healthcare professional before use, especially if you have psoriasis or other skin conditions."},
{id:"psoriolio",name:"Psoriolio",price:2000,currency:"PKR",category:"Hair & Body Oil",image:"psoriolio.jpg",stock:null,
description:"PSORI CURE Anti-Itching Body & Hair Oil is specially designed for individuals with psoriasis-prone skin and scalp. It helps control dryness, moisturize dry areas, and soothe itchy skin. Suitable for both body and hair, this oil helps maintain skin softness and supports a nourished, healthy-looking appearance.",
ingredients:["Olive Oil","Coconut Oil","Vitamin E Oil","Dhamasa Oil","Glycerine","Castor Oil","Seeds Oil","IPA"],
howTo:"Apply gently to the body, hair, and scalp, massage softly, and leave on as directed by the manufacturer.",howToNote:"",
precautions:"Keep away from direct sunlight, heat, and fire. Store in a cool, dry place and keep out of reach of children."},
{id:"fullers-earth",name:"Fuller's Earth Emollient",price:1000,currency:"PKR",category:"Mud Mask",image:"fullers-earth.jpg",stock:null,
description:"PSORI CURE Fuller's Earth Emollient is a specially formulated Multani Mud Mask designed for acne-prone and oily skin. It helps absorb excess oil, cleanse impurities, and refresh the skin. It is also suitable for skin exposed to prolonged sunlight and environmental stress, helping maintain a fresh and healthy-looking appearance.",
ingredients:["Neem Leaves","Orange Peel","Rose Water","Multani Mitti (Fuller's Earth)","Talcum Powder"],
howTo:"Apply an even layer to clean, dry skin. Leave it on for 10–15 minutes, then rinse gently with lukewarm water.",howToNote:"",
precautions:"Avoid contact with eyes and discontinue use if irritation occurs."},
{id:"soaking-solution",name:"Anti-Itching Soaking Solution",price:2200,currency:"PKR",category:"Bath Soaking Solution",image:"soaking-solution.jpg",stock:null,
description:"PSORI CURE Anti-Itching Soaking Solution is specially designed for bath-time use. It is added to bath water to help soothe itchy skin, reduce the feeling of dryness, and provide a refreshing bathing experience. It is suitable for individuals with psoriasis-prone and sensitive skin.",
ingredients:["Colloidal Oatmeal","Aloe Vera Extract","Glycerin","Panthenol (Vitamin B5)","Allantoin","Sodium PCA"],
howTo:"Add the recommended amount to lukewarm bath water, mix well, soak for 10–15 minutes, then gently pat the skin dry.",howToNote:"",
precautions:"For external use only. Avoid contact with eyes, do not use on open wounds, and discontinue use if irritation occurs. Keep out of reach of children."}
];
if (typeof module !== "undefined") module.exports = PRODUCTS;
