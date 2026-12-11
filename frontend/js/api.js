// Talks to the backend. The website and the API live on the same site, so login cookies are sent automatically.
(function () {
    const API_BASE = "/api/v1"
    const NO_REFRESH = ["/users/login", "/users/register", "/users/refresh-token", "/users/logout"]
    let refreshPromise = null

    class ApiClientError extends Error {
        constructor(message, status, errors) {
            super(message)
            this.name = "ApiClientError"
            this.status = status
            this.errors = errors || []
        }
    }

    async function parseBody(response) {
        const text = await response.text()
        try {
            return text ? JSON.parse(text) : {}
        } catch {
            return { message: text }
        }
    }

    async function rawRequest(path, options) {
        const init = {
            method: options.method || "GET",
            credentials: "same-origin",
            headers: {}
        }

        if (options.formData) {
            init.body = options.formData
        } else if (options.body !== undefined) {
            init.headers["Content-Type"] = "application/json"
            init.body = JSON.stringify(options.body)
        }

        let response
        try {
            response = await fetch(API_BASE + path, init)
        } catch {
            throw new ApiClientError("Cannot reach the server. Check your connection and try again.", 0)
        }

        const data = await parseBody(response)
        return { response, data }
    }

    // refreshes the login once; several requests that fail at the same time share one refresh call
    function refreshSession() {
        if (!refreshPromise) {
            refreshPromise = rawRequest("/users/refresh-token", { method: "POST" })
                .then(({ response }) => response.ok)
                .catch(() => false)
                .finally(() => {
                    refreshPromise = null
                })
        }
        return refreshPromise
    }

    async function request(path, options = {}) {
        let result = await rawRequest(path, options)

        if (result.response.status === 401 && !NO_REFRESH.includes(path)) {
            if (await refreshSession()) {
                result = await rawRequest(path, options)
            }
        }

        if (!result.response.ok) {
            throw new ApiClientError(
                result.data.message || "Something went wrong",
                result.response.status,
                result.data.errors
            )
        }

        return result.data.data
    }

    window.Api = {
        get: (path) => request(path),
        post: (path, body) => request(path, { method: "POST", body }),
        patch: (path, body) => request(path, { method: "PATCH", body }),
        del: (path) => request(path, { method: "DELETE" }),
        upload: (path, formData, method = "POST") => request(path, { method, formData }),
        ApiClientError
    }
})()