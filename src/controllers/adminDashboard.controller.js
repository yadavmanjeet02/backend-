import { Product } from "../models/product.model.js";
import { Order } from "../models/order.model.js";
import { User } from "../models/user.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";

const ORDER_STATUSES = ["pending","processing","shipped","delivered","cancelled"]

const roundMoney = (amount)=>Math.round(amount*100)/100

// reads a whole-number query value such as ?threshold=10
const parseWholeNumber = (value,fallback,min,max,label)=>{
    if(value===undefined){
        return fallback
    }
    const parsed = Number(value)
    if(typeof value!=="string" || value.trim()==="" || !Number.isInteger(parsed) || parsed<min || parsed>max){
        throw new ApiError(400,`${label} must be a whole number between ${min} and ${max}`)
    }
    return parsed
}

const getInventoryOverview = asyncHandler(async(req,res)=>{
    const threshold = parseWholeNumber(req.query.threshold,5,0,1000,"threshold")

    const [totals] = await Product.aggregate([
        {
            $group:{
                _id:null,
                totalProducts:{$sum:1},
                activeProducts:{$sum:{$cond:["$isActive",1,0]}},
                outOfStock:{
                    $sum:{$cond:[{$and:["$isActive",{$eq:["$stock",0]}]},1,0]}
                },
                lowStock:{
                    $sum:{
                        $cond:[
                            {$and:["$isActive",{$gt:["$stock",0]},{$lte:["$stock",threshold]}]},
                            1,
                            0
                        ]
                    }
                },
                inventoryValue:{
                    $sum:{$cond:["$isActive",{$multiply:["$price","$stock"]},0]}
                }
            }
        }
    ])

    const needsRestock = await Product.find({isActive:true,stock:{$lte:threshold}})
        .sort({stock:1,name:1})
        .limit(50)
        .select("name stock price category")
        .populate("category","name")

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                threshold,
                summary:{
                    totalProducts:totals?.totalProducts || 0,
                    activeProducts:totals?.activeProducts || 0,
                    outOfStock:totals?.outOfStock || 0,
                    lowStock:totals?.lowStock || 0,
                    inventoryValue:roundMoney(totals?.inventoryValue || 0)
                },
                needsRestock
            },
            "Inventory overview fetched successfully"
        )
    )
})

const getSalesStats = asyncHandler(async(req,res)=>{
    const days = parseWholeNumber(req.query.days,30,1,365,"days")
    const since = new Date(Date.now()-days*24*60*60*1000)

    // revenue counts orders that were paid and not cancelled
    const paidMatch = {paymentStatus:"paid",orderStatus:{$ne:"cancelled"}}

    const [statusCounts,revenueRows,topRows,dayRows,customers] = await Promise.all([
        Order.aggregate([
            {$group:{_id:"$orderStatus",count:{$sum:1}}}
        ]),
        Order.aggregate([
            {$match:paidMatch},
            {$group:{_id:null,revenue:{$sum:"$totalAmount"},orders:{$sum:1}}}
        ]),
        Order.aggregate([
            {$match:paidMatch},
            {$unwind:"$items"},
            {
                $group:{
                    _id:"$items.product",
                    name:{$first:"$items.name"},
                    unitsSold:{$sum:"$items.quantity"},
                    revenue:{$sum:{$multiply:["$items.price","$items.quantity"]}}
                }
            },
            {$sort:{unitsSold:-1,revenue:-1,_id:1}},
            {$limit:5}
        ]),
        Order.aggregate([
            {$match:{...paidMatch,paidAt:{$gte:since}}},
            {
                $group:{
                    _id:{$dateToString:{format:"%Y-%m-%d",date:"$paidAt",timezone:"Asia/Kolkata"}},
                    revenue:{$sum:"$totalAmount"},
                    orders:{$sum:1}
                }
            },
            {$sort:{_id:1}}
        ]),
        User.countDocuments({role:{$ne:"admin"}})
    ])

    const byStatus = Object.fromEntries(ORDER_STATUSES.map((status)=>[status,0]))
    statusCounts.forEach((row)=>{
        if(row._id in byStatus){
            byStatus[row._id] = row.count
        }
    })
    const totalOrders = Object.values(byStatus).reduce((sum,count)=>sum+count,0)

    const revenue = revenueRows[0] || {revenue:0,orders:0}

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                orders:{total:totalOrders,byStatus},
                revenue:{
                    total:roundMoney(revenue.revenue),
                    paidOrders:revenue.orders,
                    averageOrderValue:revenue.orders>0 ? roundMoney(revenue.revenue/revenue.orders) : 0
                },
                customers,
                topProducts:topRows.map((row)=>({
                    productId:row._id,
                    name:row.name,
                    unitsSold:row.unitsSold,
                    revenue:roundMoney(row.revenue)
                })),
                periodDays:days,
                revenueByDay:dayRows.map((row)=>({
                    date:row._id,
                    revenue:roundMoney(row.revenue),
                    orders:row.orders
                }))
            },
            "Sales statistics fetched successfully"
        )
    )
})

export {
    getInventoryOverview,
    getSalesStats
}