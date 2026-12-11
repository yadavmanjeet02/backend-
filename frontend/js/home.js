// Home page: category chips and the newest products.
(function () {
    async function loadCategories() {
        const section = document.getElementById("categories-section")
        const list = document.getElementById("category-list")

        try {
            const categories = await Api.get("/categories")
            if (!categories.length) {
                return
            }

            list.innerHTML = categories
                .map((category) => `<a class="chip" href="/products.html?category=${encodeURIComponent(category._id)}">${Shop.escapeHtml(category.name)}</a>`)
                .join("")
            section.hidden = false
        } catch {
            // categories are optional on the home page, so a failure just hides the section
        }
    }

    async function loadProducts() {
        const container = document.getElementById("latest-products")
        container.innerHTML = Shop.loadingHtml()

        try {
            const data = await Api.get("/products?sort=newest&limit=8")

            if (!data.products.length) {
                container.innerHTML = '<div class="empty">No products yet. Please check back soon.</div>'
                return
            }

            container.innerHTML = `<div class="product-grid">${data.products.map(Shop.productCard).join("")}</div>`
        } catch (error) {
            container.innerHTML = Shop.errorHtml(error.message)
            const retry = container.querySelector("[data-retry]")
            if (retry) {
                retry.addEventListener("click", loadProducts)
            }
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        Shop.initLayout()
        loadCategories()
        loadProducts()
    })
})()