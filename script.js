document.addEventListener('DOMContentLoaded', function () {
    var search = document.getElementById("search")
    var list = document.getElementById("games-list")
    var items = document.getElementsByClassName("games")
    var count = document.getElementById("count")
    var empty = document.getElementById("empty")

    function update() {
        var term = search.value.toLocaleLowerCase().trim()
        var shown = 0
        for (var i = 0; i < items.length; i++) {
            // includes() instead of search() so characters like ( or [ don't break the filter
            var match = items[i].textContent.toLocaleLowerCase().includes(term)
            items[i].style.display = match ? "" : "none"
            if (match) shown++
        }
        count.textContent = shown + (shown === 1 ? " game" : " games")
        empty.hidden = shown !== 0
    }

    search.oninput = update
    update()

    // glass highlight follows the pointer over each tile
    list.addEventListener('pointermove', function (e) {
        var li = e.target.closest('li')
        if (!li) return
        var r = li.getBoundingClientRect()
        li.style.setProperty('--mx', (e.clientX - r.left) + 'px')
        li.style.setProperty('--my', (e.clientY - r.top) + 'px')
    })

    // pointer highlight on every other button (game tiles are handled above)
    document.querySelector('.shell').addEventListener('pointermove', function (e) {
        var b = e.target.closest('button, .address, .hero-search')
        if (!b || b.closest('#games-list')) return
        var r = b.getBoundingClientRect()
        b.style.setProperty('--mx', (e.clientX - r.left) + 'px')
        b.style.setProperty('--my', (e.clientY - r.top) + 'px')
    })

    // ===== engine bridge: this layout drives the GUST engine in the hidden iframe =====
    var engine = document.getElementById('engine')
    var box = document.getElementById('engine-box')
    var tabsEl = document.getElementById('tabs')
    var address = document.getElementById('address')
    var heroInput = document.getElementById('hero-input')
    var HOME = 'ansel://newtab'
    var NS = 'http://www.w3.org/2000/svg'
    var lastSig = ''
    var pin = false // keeps the engine view open on the home screen while a GUST panel is in use

    function gdoc() { try { return engine.contentDocument } catch (e) { return null } }
    function gel(id) { var d = gdoc(); return d ? d.getElementById(id) : null }
    function gclick(id) { var b = gel(id); if (b) b.click() }

    // type into GUST's own omnibox and press its Go button
    function go(text) {
        var u = gel('url'), b = gel('go')
        text = (text || '').trim()
        if (!u || !b || !text) return false
        u.value = text
        b.click()
        return true
    }

    function icon(name) {
        var s = document.createElementNS(NS, 'svg')
        s.setAttribute('class', 'ic')
        s.setAttribute('aria-hidden', 'true')
        var u = document.createElementNS(NS, 'use')
        u.setAttribute('href', '#i-' + name)
        s.appendChild(u)
        return s
    }

    function onHome() {
        var nt = gel('newtab'), st = gel('settingsPage')
        return !nt || (nt.classList.contains('active') && !(st && st.classList.contains('active')))
    }

    function scrollToGames() {
        document.getElementById('games').scrollIntoView({ behavior: 'smooth', block: 'start' })
    }

    var actions = {
        games: function () {
            pin = false
            if (onHome()) { syncState(); return scrollToGames() }
            go(HOME) // leave the proxied page first, then scroll
            setTimeout(scrollToGames, 350)
        },
        back: function () { gclick('back') },
        forward: function () { gclick('fwd') },
        reload: function () { gclick('reload') },
        newtab: function () { pin = false; gclick('newTab') },
        home: function () { pin = false; go(HOME) },
        settings: function () { go('ansel://settings') },
        fullscreen: function () {
            if (document.fullscreenElement) document.exitFullscreen()
            else document.documentElement.requestFullscreen()
        }
    }

    document.addEventListener('click', function (e) {
        var el = e.target.closest('[data-action]')
        if (el && actions[el.dataset.action]) actions[el.dataset.action]()
        var gx = e.target.closest('[data-gust]')
        if (gx) {
            // open GUST's own panel; on the home screen, bring the engine view up first
            if (onHome()) { pin = true; syncState() }
            setTimeout(function () { gclick(gx.dataset.gust) }, 80)
        }
    })

    function submitTo(input) {
        return function (e) {
            e.preventDefault()
            if (go(input.value)) {
                input.blur()
                if (input === heroInput) input.value = ''
            }
        }
    }
    document.getElementById('address-form').addEventListener('submit', submitTo(address))
    document.getElementById('hero-form').addEventListener('submit', submitTo(heroInput))

    // mirror GUST's tabs into the sidebar
    function syncTabs(d) {
        var els = d.querySelectorAll('#tabStrip .tab[data-tab-id]')
        var parts = []
        els.forEach(function (t) {
            var title = t.querySelector('.tab-title')
            parts.push(t.dataset.tabId + '|' + t.classList.contains('active') + '|' + (title ? title.textContent : ''))
        })
        var sig = parts.join('~')
        if (sig === lastSig) return
        lastSig = sig
        tabsEl.textContent = ''
        els.forEach(function (t) {
            var id = t.dataset.tabId
            var title = t.querySelector('.tab-title')
            var text = title ? title.textContent : 'New Tab'
            var b = document.createElement('button')
            b.type = 'button'
            b.className = 'tab' + (t.classList.contains('active') ? ' on' : '')
            b.appendChild(icon(text === 'New Tab' ? 'home' : 'link'))
            var label = document.createElement('span')
            label.className = 't'
            label.textContent = text
            b.appendChild(label)
            var x = document.createElement('span')
            x.className = 'x'
            x.setAttribute('role', 'button')
            x.setAttribute('aria-label', 'Close tab')
            x.appendChild(icon('x'))
            b.appendChild(x)
            function find() { return d.querySelector('#tabStrip .tab[data-tab-id="' + id + '"]') }
            b.addEventListener('click', function () { pin = false; var g = find(); if (g) g.click() })
            x.addEventListener('click', function (e) {
                e.stopPropagation()
                var g = find(), c = g && g.querySelector('.tab-close')
                if (c) c.click()
            })
            tabsEl.appendChild(b)
        })
    }

    function syncState() {
        var d = gdoc()
        var u = d && d.getElementById('url')
        if (!u) return
        var home = onHome()
        if (!home) pin = false
        box.classList.toggle('open', !home || pin)
        document.body.classList.toggle('engine-open', !home || pin)
        if (document.activeElement !== address) address.value = home ? HOME : u.value
        syncTabs(d)
    }
    setInterval(syncState, 250)

    // ===== interactive title: letters swell and drift near the pointer, click for a balloon boing =====
    ;(function () {
        var h = document.querySelector('.hero h1')
        if (!h) return
        var text = h.textContent
        h.setAttribute('aria-label', text)
        h.textContent = ''
        var letters = []
        text.split(' ').forEach(function (word, i, all) {
            var w = document.createElement('span')
            w.className = 'w'
            w.setAttribute('aria-hidden', 'true')
            word.split('').forEach(function (ch) {
                var s = document.createElement('span')
                s.className = 'ch'
                s.textContent = ch
                w.appendChild(s)
                letters.push(s)
            })
            h.appendChild(w)
            if (i < all.length - 1) h.appendChild(document.createTextNode(' '))
        })
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

        var centers = [], box = null, px = 0, py = 0, active = false, raf = 0

        function measure() {
            h.style.transform = ''
            letters.forEach(function (el) { el.style.transform = '' })
            box = h.getBoundingClientRect()
            centers = letters.map(function (el) {
                var r = el.getBoundingClientRect()
                return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
            })
        }

        function frame() {
            raf = 0
            if (!active) {
                h.style.transform = ''
                letters.forEach(function (el) { el.style.transform = '' })
                return
            }
            var rx = ((px - (box.left + box.width / 2)) / box.width) * 10
            var ry = ((py - (box.top + box.height / 2)) / box.height) * 10
            h.style.transform = 'perspective(900px) rotateY(' + rx + 'deg) rotateX(' + (-ry) + 'deg)'
            var R = Math.max(110, box.height * 0.9)
            letters.forEach(function (el, i) {
                var dx = centers[i].x - px, dy = centers[i].y - py
                var d = Math.sqrt(dx * dx + dy * dy) || 1
                var k = Math.max(0, 1 - d / R)
                el.style.transform = k
                    ? 'translate(' + (dx / d * k * 10) + 'px,' + (dy / d * k * 10) + 'px) scale(' + (1 + k * 0.3) + ')'
                    : ''
            })
        }

        function queue() { if (!raf) raf = requestAnimationFrame(frame) }

        h.addEventListener('pointerenter', function () { measure() })
        h.addEventListener('pointermove', function (e) { px = e.clientX; py = e.clientY; active = true; queue() })
        h.addEventListener('pointerleave', function () { active = false; queue() })
        window.addEventListener('resize', function () { if (active) measure() })

        h.addEventListener('click', function (e) {
            var hit = e.target.closest('.ch')
            var from = hit ? letters.indexOf(hit) : Math.floor(letters.length / 2)
            letters.forEach(function (el, i) {
                setTimeout(function () {
                    el.classList.remove('boing')
                    void el.offsetWidth
                    el.classList.add('boing')
                }, Math.abs(i - from) * 45)
            })
        })
        h.addEventListener('animationend', function (e) { e.target.classList.remove('boing') })
    })()
})
