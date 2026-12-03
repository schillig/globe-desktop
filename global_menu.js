/* global_menu.js — Globes Recursive Global Breadcrumb Menu Engine */
(function (globalScope) {
  "use strict";

  const CATEGORY_ORDER = {
    star: 0, planet: 1, dwarf: 2, comet: 3, asteroid: 4,
    moon: 5, station: 6, spacecraft: 7, escaping: 8, other: 99,
  };

  const CATEGORY_LABELS = {
    star: "Star", planet: "Planets", dwarf: "Dwarf Planets",
    comet: "Comets", asteroid: "Asteroids", moon: "Moons",
    station: "Space Stations", spacecraft: "Spacecraft",
    escaping: "Escaping Solar System", other: "Objects",
  };

  const DEFAULT_CATALOG = [
    { id: "250au", label: "250 AU", parentId: null, category: "other", order: 0, hasView: true },

    { id: "sun",         label: "Sun",          parentId: "250au", category: "star",     order: 0, hasView: true },
    { id: "voyager1",    label: "Voyager 1",    parentId: "250au", category: "escaping", order: 1, hasView: true },
    { id: "pioneer10",   label: "Pioneer 10",   parentId: "250au", category: "escaping", order: 2, hasView: true },
    { id: "voyager2",    label: "Voyager 2",    parentId: "250au", category: "escaping", order: 3, hasView: true },
    { id: "pioneer11",   label: "Pioneer 11",   parentId: "250au", category: "escaping", order: 4, hasView: true },
    { id: "newhorizons", label: "New Horizons", parentId: "250au", category: "escaping", order: 5, hasView: true },

    { id: "mercury", label: "Mercury",         parentId: "sun", category: "planet", order: 1, hasView: true },
    { id: "venus",   label: "Venus",           parentId: "sun", category: "planet", order: 2, hasView: true },
    { id: "earth",   label: "Earth",           parentId: "sun", category: "planet", order: 3, hasView: true },
    { id: "mars",    label: "Mars",            parentId: "sun", category: "planet", order: 4, hasView: true },
    { id: "jupiter", label: "Jupiter",         parentId: "sun", category: "planet", order: 5, hasView: true },
    { id: "saturn",  label: "Saturn",          parentId: "sun", category: "planet", order: 6, hasView: true },
    { id: "uranus",  label: "Uranus",          parentId: "sun", category: "planet", order: 7, hasView: true },
    { id: "neptune", label: "Neptune",         parentId: "sun", category: "planet", order: 8, hasView: true },
    { id: "pluto",   label: "Pluto",           parentId: "sun", category: "dwarf",  order: 1, hasView: true },
    { id: "ceres",   label: "Ceres",           parentId: "sun", category: "dwarf",  order: 2, hasView: true },
    { id: "halley",  label: "Comet 1P/Halley", parentId: "sun", category: "comet",  order: 1, hasView: true },

    { id: "moon",      label: "Moon",      parentId: "earth",   category: "moon",    order: 1, hasView: true },
    { id: "iss",       label: "ISS",       parentId: "earth",   category: "station", order: 1, hasView: true },
    { id: "tiangong",  label: "Tiangong",  parentId: "earth",   category: "station", order: 2, hasView: true },
    { id: "phobos",    label: "Phobos",    parentId: "mars",    category: "moon",    order: 1, hasView: true },
    { id: "deimos",    label: "Deimos",    parentId: "mars",    category: "moon",    order: 2, hasView: true },
    { id: "io",        label: "Io",        parentId: "jupiter", category: "moon",    order: 1, hasView: true },
    { id: "europa",    label: "Europa",    parentId: "jupiter", category: "moon",    order: 2, hasView: true },
    { id: "ganymede",  label: "Ganymede",  parentId: "jupiter", category: "moon",    order: 3, hasView: true },
    { id: "callisto",  label: "Callisto",  parentId: "jupiter", category: "moon",    order: 4, hasView: true },
    { id: "titan",     label: "Titan",     parentId: "saturn",  category: "moon",    order: 1, hasView: true },
    { id: "enceladus", label: "Enceladus", parentId: "saturn",  category: "moon",    order: 2, hasView: true },
  ];

  function normalizeId(rawId) {
    return String(rawId || "").trim().toLowerCase();
  }

  class GlobalBreadcrumbMenu {
    constructor(options = {}) {
      this.container = options.container || document.body;
      this.rootId = normalizeId(options.rootId || "250au");
      this.activeId = this.rootId;
      this.closeDelayMs = typeof options.closeDelayMs === "number" ? options.closeDelayMs : 140;
      this.onSelect = typeof options.onSelect === "function" ? options.onSelect : null;
      this.registry = new Map();
      this._renderQueued = false;

      this.el = document.createElement("nav");
      this.el.id = "globes-global-menu";
      this.el.className = "globes-menu-bar";
      this.el.setAttribute("aria-label", "Globes global object navigation");
      this.container.appendChild(this.el);

      this._onRegisterEvt = (evt) => {
        if (evt && evt.detail) this.register(evt.detail);
      };
      this._onExternalViewEvt = (evt) => {
        const targetId = evt && evt.detail && (evt.detail.id || evt.detail);
        if (targetId) this.setActive(targetId, { silent: true });
      };
      globalScope.addEventListener("globes:register-object", this._onRegisterEvt);
      globalScope.addEventListener("globes:view-changed", this._onExternalViewEvt);
    }

    register(input) {
      const items = Array.isArray(input) ? input : [input];
      for (const raw of items) {
        if (!raw || !raw.id) continue;
        const id = normalizeId(raw.id);
        const existing = this.registry.get(id) || {};
        const parentRaw =
          raw.parentId !== undefined ? raw.parentId
            : raw.parent !== undefined ? raw.parent
            : raw.orbits !== undefined ? raw.orbits
            : existing.parentId;
        const parentId =
          parentRaw === null || parentRaw === undefined || parentRaw === ""
            ? null : normalizeId(parentRaw);

        this.registry.set(id, {
          id,
          rawId: raw.rawId || existing.rawId || raw.id,
          label: raw.label || raw.name || existing.label || raw.id,
          parentId,
          hasView: raw.hasView !== undefined ? Boolean(raw.hasView)
            : existing.hasView !== undefined ? existing.hasView : true,
          category: (raw.category || raw.type || existing.category || "other").toLowerCase(),
          order: raw.order !== undefined ? raw.order
            : existing.order !== undefined ? existing.order : Infinity,
          meta: raw.meta !== undefined ? raw.meta : existing.meta || null,
        });
      }
      this._scheduleRender();
      return this;
    }

    syncFromRegistry(source) {
      if (!source) return this;
      const entries = [];
      if (Array.isArray(source)) {
        for (const item of source) entries.push(item);
      } else if (source instanceof Map) {
        for (const [key, val] of source.entries()) entries.push(Object.assign({ id: key }, val));
      } else if (typeof source === "object") {
        for (const key of Object.keys(source)) {
          const val = source[key];
          if (val && typeof val === "object") entries.push(Object.assign({ id: val.id || key }, val));
        }
      }
      if (entries.length) this.register(entries);
      return this;
    }

    update(id, patch) {
      const key = normalizeId(id);
      const existing = this.registry.get(key);
      if (!existing) return this;
      this.registry.set(key, Object.assign({}, existing, patch, { id: key }));
      this._scheduleRender();
      return this;
    }

    unregister(id) {
      const key = normalizeId(id);
      const target = this.registry.get(key);
      if (!target || key === this.rootId) return this;
      const currentPathIds = this.getPath(this.activeId).map((n) => n.id);
      this.registry.delete(key);
      if (currentPathIds.includes(key)) {
        const fallback = target.parentId && this.registry.has(target.parentId)
          ? target.parentId : this.rootId;
        this.setActive(fallback, { silent: false });
      } else {
        this._scheduleRender();
      }
      return this;
    }

    setActive(id, options = {}) {
      const key = normalizeId(id);
      if (!this.registry.has(key)) return false;
      this.activeId = key;
      this.render();
      if (!options.silent) {
        const node = this.registry.get(key);
        const path = this.getPath(key);
        if (this.onSelect) this.onSelect(node.rawId || node.id, node, path);
        if (typeof globalScope.GLOBES_VIEW_HANDLER === "function") {
          globalScope.GLOBES_VIEW_HANDLER(node.rawId || node.id, node, path);
        }
        globalScope.dispatchEvent(new CustomEvent("globes:select-object", {
          detail: { id: node.rawId || node.id, normalizedId: node.id, node, path },
        }));
      }
      return true;
    }

    getPath(id = this.activeId) {
      const path = [];
      const seen = new Set();
      let cursor = this.registry.get(normalizeId(id));
      while (cursor && !seen.has(cursor.id)) {
        seen.add(cursor.id);
        path.push(cursor);
        cursor = cursor.parentId ? this.registry.get(cursor.parentId) : null;
      }
      path.reverse();
      if (!path.length && this.registry.has(this.rootId)) return [this.registry.get(this.rootId)];
      return path;
    }

    getViewableChildren(parentId) {
      const key = normalizeId(parentId);
      const children = [];
      for (const node of this.registry.values()) {
        if (node.parentId === key && node.hasView) children.push(node);
      }
      children.sort((a, b) => {
        const catA = CATEGORY_ORDER[a.category] ?? CATEGORY_ORDER.other;
        const catB = CATEGORY_ORDER[b.category] ?? CATEGORY_ORDER.other;
        if (catA !== catB) return catA - catB;
        if (a.order !== b.order) return a.order - b.order;
        return a.label.localeCompare(b.label);
      });
      return children;
    }

    _scheduleRender() {
      if (this._renderQueued) return;
      this._renderQueued = true;
      requestAnimationFrame(() => {
        this._renderQueued = false;
        this.render();
      });
    }

    render() {
      const path = this.getPath(this.activeId);
      const activeIds = new Set(path.map((n) => n.id));
      this.el.innerHTML = "";

      path.forEach((node, index) => {
        if (index > 0) {
          const sep = document.createElement("span");
          sep.className = "globes-pill-sep";
          sep.textContent = "›";
          this.el.appendChild(sep);
        }

        const children = this.getViewableChildren(node.id);
        const slot = document.createElement("div");
        slot.className = "globes-pill-slot";

        const pill = document.createElement("button");
        pill.type = "button";
        pill.className = "globes-pill";
        if (index === path.length - 1) pill.classList.add("is-active");
        pill.dataset.objectId = node.id;

        const labelSpan = document.createElement("span");
        labelSpan.textContent = node.label;
        pill.appendChild(labelSpan);

        if (children.length > 0) {
          const caret = document.createElement("span");
          caret.className = "globes-pill-caret";
          caret.textContent = "▾";
          pill.appendChild(caret);
        }

        pill.addEventListener("click", (e) => {
          e.stopPropagation();
          slot.classList.remove("is-open");
          this.setActive(node.id, { silent: false });
        });

        slot.appendChild(pill);

        if (children.length > 0) {
          const wrap = document.createElement("div");
          wrap.className = "globes-dropdown-wrap";
          const dropdown = document.createElement("div");
          dropdown.className = "globes-dropdown";

          const distinctCategories = new Set(children.map((c) => c.category));
          const showGroupHeaders = distinctCategories.size > 1;
          let lastCategory = null;

          for (const child of children) {
            if (showGroupHeaders && child.category !== lastCategory) {
              if (lastCategory !== null) {
                const divider = document.createElement("div");
                divider.className = "globes-dropdown-divider";
                dropdown.appendChild(divider);
              }
              const groupLabel = document.createElement("div");
              groupLabel.className = "globes-dropdown-group-label";
              groupLabel.textContent = CATEGORY_LABELS[child.category] || child.category;
              dropdown.appendChild(groupLabel);
              lastCategory = child.category;
            }

            const itemBtn = document.createElement("button");
            itemBtn.type = "button";
            itemBtn.className = "globes-dropdown-item";
            if (activeIds.has(child.id)) itemBtn.classList.add("is-selected");
            itemBtn.dataset.objectId = child.id;

            const nameSpan = document.createElement("span");
            nameSpan.textContent = child.label;
            itemBtn.appendChild(nameSpan);

            const grandChildren = this.getViewableChildren(child.id);
            if (grandChildren.length > 0) {
              const subHint = document.createElement("span");
              subHint.className = "globes-dropdown-item-sub";
              subHint.textContent = `${grandChildren.length} ›`;
              itemBtn.appendChild(subHint);
            }

            itemBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              slot.classList.remove("is-open");
              this.setActive(child.id, { silent: false });
            });

            dropdown.appendChild(itemBtn);
          }

          wrap.appendChild(dropdown);
          slot.appendChild(wrap);

          let closeTimer = null;
          slot.addEventListener("mouseenter", () => {
            if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
            this.el.querySelectorAll(".globes-pill-slot.is-open").forEach((other) => {
              if (other !== slot) other.classList.remove("is-open");
            });
            slot.classList.add("is-open");
          });

          slot.addEventListener("mouseleave", () => {
            closeTimer = setTimeout(() => { slot.classList.remove("is-open"); }, this.closeDelayMs);
          });
        }

        this.el.appendChild(slot);
      });
    }

    destroy() {
      globalScope.removeEventListener("globes:register-object", this._onRegisterEvt);
      globalScope.removeEventListener("globes:view-changed", this._onExternalViewEvt);
      this.el.remove();
    }
  }

  function autoInit() {
    if (globalScope.globesMenu instanceof GlobalBreadcrumbMenu) return;
    const menu = new GlobalBreadcrumbMenu({ rootId: "250au" });
    menu.register(DEFAULT_CATALOG);
    const existingRegistry =
      globalScope.GLOBES_REGISTRY ||
      globalScope.globesRegistry ||
      (globalScope.GlobesRegistry && globalScope.GlobesRegistry.objects);
    if (existingRegistry) menu.syncFromRegistry(existingRegistry);
    globalScope.globesMenu = menu;
    globalScope.globesRegisterObject = (obj) => menu.register(obj);
  }

  globalScope.GlobalBreadcrumbMenu = GlobalBreadcrumbMenu;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { GlobalBreadcrumbMenu, DEFAULT_CATALOG };
  }
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", autoInit);
    } else {
      autoInit();
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
