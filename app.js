import { auth, db, signInAnonymously, onAuthStateChanged, collection, getDocs } from './firebase.js';
import { appState } from './state.js';
import { ui } from './ui.js';
import { uiModal } from './modal.js';
import { handlePDFUpload } from './pdfProcessor.js';
import { cbtEngine } from './cbtEngine.js';

// Construct the main app object and expose to window for inline HTML onclick handlers
window.app = {
    handlePDFUpload: () => handlePDFUpload(window.app.fetchTests),
    switchView: ui.switchView,
    
    init: async () => {
        ui.showLoading("Initializing Environment...");
        try {
            await signInAnonymously(auth);
        } catch (e) {
            uiModal.show("Auth Failed", "Could not connect to Firebase.");
            console.error(e);
        }
        ui.hideLoading();
    },

    fetchTests: async () => {
        if (!appState.user) return;
        
        // Standardized Firestore Path
        const testsCol = collection(db, 'tests');
        
        try {
            const snapshot = await getDocs(testsCol);
            appState.tests = [];
            snapshot.forEach(doc => appState.tests.push({ id: doc.id, ...doc.data() }));
            window.app.renderTestList();
        } catch (error) {
            uiModal.show("Error", "Could not retrieve tests.");
            console.error(error);
        }
    },

    renderTestList: () => {
        const listDiv = document.getElementById('test-list');
        listDiv.innerHTML = '';
        appState.tests.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        if (appState.tests.length === 0) {
            listDiv.innerHTML = '<div class="p-8 text-center text-gray-500 bg-gray-50 rounded-lg border border-dashed">No tests available.</div>';
            return;
        }

        appState.tests.forEach(test => {
            const hasSavedSession = localStorage.getItem(`jee_session_${test.id}`);
            const btnText = hasSavedSession ? 'Resume Test' : 'Start Test';
            const btnClass = hasSavedSession ? 'bg-orange-500 hover:bg-orange-600' : 'bg-green-600 hover:bg-green-700';

            const div = document.createElement('div');
            div.className = "p-5 border border-gray-200 rounded-lg shadow-sm flex justify-between items-center bg-white hover:border-blue-300 transition-colors";
            div.innerHTML = `
                <div>
                    <div class="font-bold text-lg text-gray-800">${test.name}</div>
                    <div class="text-sm text-gray-500 mt-1 flex gap-3">
                        <span class="bg-gray-100 px-2 py-0.5 rounded border">Total Qs: ${test.totalQuestions || 0}</span>
                        <span class="bg-gray-100 px-2 py-0.5 rounded border">Time: ${test.duration} Min</span>
                    </div>
                </div>
                <button onclick="cbtEngine.prepareTest('${test.id}')" class="${btnClass} text-white px-6 py-2.5 rounded-lg font-bold shadow transition-colors shrink-0">
                    ${btnText}
                </button>
            `;
            listDiv.appendChild(div);
        });
    }
};

// Expose CBT Engine globally for HTML navigation controls
window.cbtEngine = cbtEngine;

// --- Global Event Listeners ---

// 1. Keyboard Navigation Protection
window.addEventListener('keydown', (e) => {
    if (!document.getElementById('cbt-view').classList.contains('hidden')) {
        if (e.key === "F5" || (e.ctrlKey && e.key === "r")) {
            e.preventDefault(); 
            uiModal.show("Action Blocked", "Refreshing is disabled.");
        }
        if (e.key === "ArrowRight" && appState.currentQuestionIdx < appState.currentQuestions.length - 1) {
            cbtEngine.jumpToQuestion(appState.currentQuestionIdx + 1);
        }
        if (e.key === "ArrowLeft" && appState.currentQuestionIdx > 0) {
            cbtEngine.jumpToQuestion(appState.currentQuestionIdx - 1);
        }
    }
});

// 2. Prevent Accidental Reload
window.onbeforeunload = () => {
    return document.getElementById('cbt-view').classList.contains('hidden') ? null : "Active examination.";
};

// 3. Mount Authentication Observer
onAuthStateChanged(auth, (user) => {
    appState.user = user;
    if (user) { 
        document.getElementById('dash-uid').innerText = user.uid.substring(0, 8); 
        window.app.fetchTests(); 
        ui.switchView('dashboard-view'); 
    }
});

// Start Application
window.app.init();