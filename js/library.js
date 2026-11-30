/**
 * library.js
 * The pictures of the left sidebar. Each entry is a graph (see model.js); the one that is open is
 * edited through state.graph and written back when another tab is opened or the library is saved.
 */
import { parseTikz, splitLibrary, libraryHeader, libraryEntry } from './tikz-io.js';
import { generatePermalink } from './permalink.js';
import { newGraph, normalizeGraph } from './model.js';
import { boxForMode } from './bbox.js';
import { showMessage, askConfirm, askText } from './dialog.js';

let library = [];
let activeTabIndex = -1;
let deps = {}; // DOM elements and callbacks of the main app

export function initLibrary(dependencies) { deps = dependencies; }
export function getLibrary() { return library; }
export function getActiveTabIndex() { return activeTabIndex; }

export function renderTabs() {
    deps.tabsContainer.innerHTML = '';
    library.forEach((item, index) => {
        const wrapper = document.createElement('div');
        wrapper.className = 'sidebar-tab-item' + (index === activeTabIndex ? ' active-tab' : '');
        wrapper.addEventListener('click', () => switchTab(index));

        const nameSpan = document.createElement('span');
        nameSpan.className = 'tab-name';
        nameSpan.innerText = item.name;

        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'tab-actions';

        const renameBtn = document.createElement('button');
        renameBtn.className = 'tab-action-btn';
        renameBtn.innerHTML = '<span class="tab-icon edit-icon"></span>';
        renameBtn.title = 'Rename';
        renameBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            askText('New name for this picture:', item.name).then(newName => {
                if (newName && newName.trim() !== '') {
                    item.name = newName.trim();
                    if (library.indexOf(item) === activeTabIndex) deps.setCurrentName(item.name);
                    renderTabs();
                }
            });
        });

        const copyBtn = document.createElement('button');
        copyBtn.className = 'tab-action-btn';
        copyBtn.innerHTML = '<span class="tab-icon copy-icon"></span>';
        copyBtn.title = 'Duplicate';
        copyBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            saveCurrentTab();
            const at = library.indexOf(item);
            const copy = JSON.parse(JSON.stringify(item));
            copy.name = uniqueName(item.name + ' copy');
            library.splice(at + 1, 0, copy);
            if (activeTabIndex > at) activeTabIndex++;
            switchTab(at + 1);
        });

        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'tab-action-btn';
        deleteBtn.innerHTML = '<span class="tab-icon trash-icon"></span>';
        deleteBtn.title = 'Delete';
        deleteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            askConfirm(`Delete the picture "${item.name}" from the library?`, 'Delete').then(yes => {
                const at = library.indexOf(item);
                if (yes && at !== -1) deleteTab(at);
            });
        });

        actionsDiv.appendChild(renameBtn);
        actionsDiv.appendChild(copyBtn);
        actionsDiv.appendChild(deleteBtn);
        wrapper.appendChild(nameSpan);
        wrapper.appendChild(actionsDiv);
        deps.tabsContainer.appendChild(wrapper);
    });
}

function uniqueName(base) {
    const names = new Set(library.map(t => t.name));
    if (!names.has(base)) return base;
    for (let i = 2; ; i++) if (!names.has(`${base} ${i}`)) return `${base} ${i}`;
}

function deleteTab(index) {
    library.splice(index, 1);
    if (library.length === 0) {
        activeTabIndex = -1;
        loadCurrentTab();
    } else if (index === activeTabIndex) {
        activeTabIndex = Math.max(0, index - 1);
        loadCurrentTab();
    } else if (index < activeTabIndex) {
        activeTabIndex--;
    }
    renderTabs();
}

export function switchTab(index) {
    if (index === activeTabIndex) return;
    saveCurrentTab();
    activeTabIndex = index;
    loadCurrentTab();
    renderTabs();
}

export function addNewTab(skipPrompt = false) {
    const defaultName = uniqueName('Graph ' + (library.length + 1));
    if (skipPrompt) { createTab(defaultName); return; }
    askText('Name for the new picture:', defaultName).then(name => {
        if (name && name.trim() !== '') createTab(name);
    });
}

function createTab(newName) {
    saveCurrentTab();
    // A new picture continues with the settings currently in use
    const cur = deps.getCurrentGraph ? deps.getCurrentGraph() : null;
    const settings = {};
    if (cur) ['scale', 'xscale', 'yscale', 'lineWidth', 'loopSize', 'vertexSize', 'vertexFont', 'labelSize', 'dotSize', 'legLength', 'bboxMode'].forEach(k => { settings[k] = cur[k]; });
    library.push(newGraph(newName.trim(), settings));
    activeTabIndex = library.length - 1;
    loadCurrentTab();
    renderTabs();
}

export function saveCurrentTab() {
    if (activeTabIndex !== -1 && library[activeTabIndex]) {
        const name = library[activeTabIndex].name;
        const copy = JSON.parse(JSON.stringify(deps.getCurrentGraph()));
        copy.name = name;
        tabHistories.set(copy, tabHistories.get(library[activeTabIndex]));
        if (historyOwner === library[activeTabIndex]) historyOwner = copy;
        library[activeTabIndex] = copy;
    }
}

// Undo history of every tab; it is not part of the tab, so it never ends up in files or permalinks
const tabHistories = new WeakMap();
let historyOwner = null;

export function loadCurrentTab() {
    if (historyOwner && deps.getHistory) tabHistories.set(historyOwner, deps.getHistory());
    const tab = (activeTabIndex !== -1 && library[activeTabIndex]) || null;
    historyOwner = tab;
    deps.loadGraph(tab, tab ? tabHistories.get(tab) : null);
}

// Replaces the whole library, e.g. by a permalink or an autosaved one
export function replaceLibrary(items, index = 0) {
    library = items.map(normalizeGraph);
    activeTabIndex = -1;
    historyOwner = null;
    renderTabs();
    if (library.length > 0) switchTab(Math.min(Math.max(index, 0), library.length - 1));
    else loadCurrentTab();
}

export function clearLibrary() {
    if (library.length === 0) return;
    askConfirm('Clear the entire library? Pictures you have not exported will be lost.', 'Clear').then(yes => {
        if (!yes) return;
        library = [];
        activeTabIndex = -1;
        historyOwner = null;
        loadCurrentTab();
        renderTabs();
    });
}

// Auto-Box and Max-Box of tabs that are not open can be out of date: another tab may have grown,
// or the padding may have changed since. Recompute them.
export function refreshAutoBoxes(pad = 0) {
    library.forEach(item => {
        const b = boxForMode(item, item.bboxMode ?? 'off', library, pad);
        if (b !== undefined) item.bbox = b;
    });
}

/** The text of the library file. */
export function libraryText(url = '', pad = 0) {
    refreshAutoBoxes(pad);
    return libraryHeader(url) + library.map(libraryEntry).join('');
}

export async function exportLibrary() {
    if (library.length === 0) {
        showMessage('The library is empty, so there is nothing to export.');
        return;
    }
    saveCurrentTab();
    let url = '';
    try { url = await generatePermalink(library, activeTabIndex); } catch (e) { console.error('Error generating the permalink for export:', e); }
    const blob = new Blob([libraryText(url, deps.getPad ? deps.getPad() : 0)], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'graph_library.tex';
    a.click();
}

export function importLibrary(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
        processImportedContent(event.target.result);
        document.getElementById('file-upload').value = '';
    };
    reader.readAsText(file);
}

function askUserConflictModal(name) {
    return new Promise((resolve) => {
        const overlay = document.getElementById('merge-modal-overlay');
        const text = document.getElementById('merge-modal-text');
        text.textContent = '';
        text.append('The picture ');
        const b = document.createElement('b');
        b.style.color = '#4CAF50';
        b.textContent = `"${name}"`;
        text.append(b, ' already exists in your library. Replace it?');
        overlay.style.display = 'flex';
        const ids = { 'modal-btn-yes': 'yes', 'modal-btn-no': 'no', 'modal-btn-all-yes': 'all-yes', 'modal-btn-all-no': 'all-no' };
        const done = (choice) => {
            Object.keys(ids).forEach(id => { const btn = document.getElementById(id); btn.replaceWith(btn.cloneNode(true)); });
            overlay.style.display = 'none';
            resolve(choice);
        };
        Object.entries(ids).forEach(([id, choice]) => document.getElementById(id).addEventListener('click', () => done(choice)));
    });
}

/** Reads all pictures of a library file: [graph]. */
export function graphsFromLibraryText(content) {
    return splitLibrary(content).map(({ name, tikz }) => {
        const g = parseTikz(tikz);
        g.name = name;
        delete g.unreadLines;
        return g;
    });
}

export async function processImportedContent(content) {
    saveCurrentTab();
    const imported = graphsFromLibraryText(content);
    if (imported.length === 0) {
        showMessage('No graphs were found in this file. A library defines them as \\csname graph:NAME\\endcsname.');
        return;
    }
    let overwriteAll = false, keepAll = false;
    for (const g of imported) {
        const existing = library.findIndex(c => c.name === g.name);
        if (existing === -1) { library.push(g); continue; }
        let decision = overwriteAll ? 'yes' : keepAll ? 'no' : await askUserConflictModal(g.name);
        if (decision === 'all-yes') { overwriteAll = true; decision = 'yes'; }
        else if (decision === 'all-no') { keepAll = true; decision = 'no'; }
        if (decision === 'yes') {
            if (historyOwner === library[existing]) historyOwner = null; // its undo history belongs to the old picture
            library[existing] = g;
        }
    }
    if (activeTabIndex === -1 && library.length > 0) activeTabIndex = 0;
    loadCurrentTab();
    renderTabs();
}
