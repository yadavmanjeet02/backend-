import { Product } from "../models/product.model.js";

// puts stock back for items shaped like { product, quantity }
export const restoreStock = async(items)=>{
    await Promise.all(
        items.map((item)=>
            Product.updateOne({_id:item.product},{$inc:{stock:item.quantity}})
        )
    )
}