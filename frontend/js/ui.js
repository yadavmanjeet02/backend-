// Shared helpers used by every page: header, footer, cart badge, toasts, product cards.
(function () {
    const PLACEHOLDER_IMAGE =
        "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 120'%3E%3Crect width='120' height='120' fill='%23e5e7eb'/%3E%3Cpath d='M30 82l22-28 16 20 10-12 12 20z' fill='%239ca3af'/%3E%3C/svg%3E"

    const state = { user: null }

    const priceFormatter = new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
    })

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, (character) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[character]))
    }

    function formatPrice(amount) {
        return priceFormatter.format(Number(amount) || 0)
    }

    function toast(message, type = "info", duration = 4000) {
        let container = document.getElementById("toast-container")
        if (!container) {
            container = document.createElement("div")
            container.id = "toast-container"
            container.setAttribute("role", "status")
            container.setAttribute("aria-live", "polite")
            document.body.appendChild(container)
        }

        const item = document.createElement("div")
        item.className = `toast toast-${type}`
        item.textContent = message
        container.appendChild(item)
        setTimeout(() => item.remove(), duration)
    }

    function loadingHtml() {
        return '<div class="spinner" role="status" aria-label="Loading"></div>'
    }

    // the caller attaches the click handler to the [data-retry] button
    function errorHtml(message) {
        return `<div class="notice notice-error">${escapeHtml(message)} <button type="button" class="btn btn-small btn-outline" data-retry>Try again</button></div>`
    }

    function productCard(product) {
        const image = product.images && product.images[0] ? product.images[0].url : PLACEHOLDER_IMAGE
        const category = product.category && product.category.name ? product.category.name : ""
        const soldOut = product.stock === 0 ? '<span class="stock-badge">Out of stock</span>' : ""

        return `
            <a class="product-card" href="/product.html?id=${encodeURIComponent(product._id)}">
                <div class="product-image">
                    <img src="${escapeHtml(image)}" alt="${escapeHtml(product.name)}" loading="lazy">
                    ${soldOut}
                </div>
                <div class="product-info">
                    <h3>${escapeHtml(product.name)}</h3>
                    <p class="product-category">${escapeHtml(category)}</p>
                    <p class="product-price">${formatPrice(product.price)}</p>
                </div>
            </a>`
    }

    function renderShell() {
        const header = document.getElementById("site-header")
        if (header) {
            header.className = "site-header"
            header.innerHTML = `
                <div class="container header-inner">
                    <a class="brand" href="/">eShop</a>
                    <button type="button" class="nav-toggle" aria-label="Toggle menu" aria-expanded="false" aria-controls="main-nav">&#9776;</button>
                    <nav class="nav" id="main-nav" aria-label="Main">
                        <a href="/">Home</a>
                        <a href="/products.html">Products</a>
                        <span id="auth-links"></span>
                    </nav>
                </div>`

            const toggle = header.querySelector(".nav-toggle")
            const nav = header.querySelector("#main-nav")
            toggle.addEventListener("click", () => {
                const open = nav.classList.toggle("open")
                toggle.setAttribute("aria-expanded", String(open))
            })

            const path = location.pathname === "/index.html" ? "/" : location.pathname
            nav.querySelectorAll("a[href]").forEach((link) => {
                if (link.getAttribute("href") === path) {
                    link.setAttribute("aria-current", "page")
                }
            })
        }

        const footer = document.getElementById("site-footer")
        if (footer) {
            footer.className = "site-footer"
            footer.textContent = `\u00A9 ${new Date().getFullYear()} eShop. All rights reserved.`
        }
    }

    function loggedInHtml(user) {
        const firstName = String(user.fullname || user.username || "").split(" ")[0]
        const adminLink = user.role === "admin" ? '<a href="/admin/index.html">Admin</a>' : ""

        return `
            <a href="/cart.html">Cart <span class="badge" id="cart-count" hidden>0</span></a>
            <a href="/orders.html">My orders</a>
            ${adminLink}
            <a href="/profile.html">Hi, ${escapeHtml(firstName)}</a>
            <button type="button" class="link-button" id="logout-button">Logout</button>`
    }

    function loggedOutHtml() {
        return `
            <a href="/login.html">Login</a>
            <a class="btn btn-primary btn-small" href="/register.html">Sign up</a>`
    }

    async function updateCartCount() {
        const badge = document.getElementById("cart-count")
        if (!badge) {
            return
        }

        try {
            const cart = await Api.get("/cart")
            const count = cart.totalQuantity || 0
            badge.textContent = count
            badge.hidden = count === 0
        } catch {
            badge.hidden = true
        }
    }

    async function refreshAuthArea() {
        const area = document.getElementById("auth-links")
        if (!area) {
            return
        }

        try {
            state.user = await Api.get("/users/current-user")
        } catch (error) {
            state.user = null
            // 401 just means "not logged in"; anything else is worth telling the visitor
            if (error.status !== 401) {
                toast(error.message, "error")
            }
        }

        area.innerHTML = state.user ? loggedInHtml(state.user) : loggedOutHtml()

        const logoutButton = document.getElementById("logout-button")
        if (logoutButton) {
            logoutButton.addEventListener("click", async () => {
                logoutButton.disabled = true
                try {
                    await Api.post("/users/logout")
                    location.href = "/"
                } catch (error) {
                    logoutButton.disabled = false
                    toast(error.message, "error")
                }
            })
        }

        if (state.user) {
            updateCartCount()
        }
    }

    async function initLayout() {
        renderShell()
        await refreshAuthArea()
        return state.user
    }

    window.Shop = {
        state,
        PLACEHOLDER_IMAGE,
        escapeHtml,
        formatPrice,
        toast,
        loadingHtml,
        errorHtml,
        productCard,
        updateCartCount,
        initLayout
    }
})()