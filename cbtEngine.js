import { db, collection, getDocs, addDoc } from './firebase.js';
import { appState } from './state.js';
import { ui } from './ui.js';
import { uiModal } from './modal.js';

export const cbtEngine = {
    
    prepareTest: async (testId) => {
        const test = appState.tests.find(t => t.id === testId);
        if (!test) return;

        ui.showLoading("Downloading Test Assets...", "Fetching high-quality question images.");
        
        try {
            // Standardized Firestore dynamic collection fetch
            const dynamicQuestionsColName = `questions_${test.id}`;
            const questionsCol = collection(db, dynamicQuestionsColName);
            const qSnap = await getDocs(questionsCol);
            
            appState.currentQuestions = [];
            qSnap.forEach(doc => appState.currentQuestions.push(doc.data()));
            appState.currentQuestions.sort((a,b) => a.questionNumber - b.questionNumber);
            
            if(appState.currentQuestions.length === 0) throw new Error("No images found.");
        } catch(e) {
            console.error(e);
            ui.hideLoading();
            uiModal.show("Error", "Could not load images for this test.");
            return;
        }

        ui.hideLoading();
        
        const sessionKey = `jee_session_${test.id}`;
        const savedSession = localStorage.getItem(sessionKey);

        if (savedSession) {
            uiModal.show("Resume Session", "An incomplete attempt was found. Resume?", "confirm", () => {
                cbtEngine.loadStateAndStart(test, JSON.parse(savedSession));
            });
        } else {
            uiModal.show("Start Test", "Options are visible inside the image. Select the corresponding radio button below to answer.", "confirm", () => {
                cbtEngine.startFresh(test);
            });
        }
    },

    startFresh: (test) => {
        appState.currentTest = test;
        appState.currentQuestionIdx = 0;
        appState.timeLeft = test.duration * 60;
        appState.responses = {};
        for(let i=0; i<appState.currentQuestions.length; i++) {
            appState.responses[i] = { status: 0, option: null };
        }
        appState.responses[0].status = 1; 
        cbtEngine.bootUI();
    },

    loadStateAndStart: (test, state) => {
        appState.currentTest = test;
        appState.responses = state.responses;
        appState.timeLeft = state.timeLeft;
        appState.currentQuestionIdx = state.currentQuestionIdx;
        cbtEngine.bootUI();
    },

    bootUI: () => {
        ui.switchView('cbt-view');
        document.getElementById('cbt-test-name').innerText = appState.currentTest.name;
        document.getElementById('cbt-uid-display').innerText = appState.user.uid.substring(0, 10);
        
        cbtEngine.buildPalette();
        cbtEngine.renderQuestion(appState.currentQuestionIdx);
        cbtEngine.startTimer();
        cbtEngine.saveSession();
    },

    saveSession: () => {
        if(!appState.currentTest) return;
        const stateObj = { responses: appState.responses, timeLeft: appState.timeLeft, currentQuestionIdx: appState.currentQuestionIdx };
        localStorage.setItem(`jee_session_${appState.currentTest.id}`, JSON.stringify(stateObj));
    },
    
    clearSession: () => localStorage.removeItem(`jee_session_${appState.currentTest.id}`),

    startTimer: () => {
        clearInterval(appState.timerInterval);
        const display = document.getElementById('timer-display');
        
        appState.timerInterval = setInterval(() => {
            if (appState.timeLeft <= 0) {
                clearInterval(appState.timerInterval);
                uiModal.show("Time Up", "Test auto-submitting.", "alert", () => cbtEngine.processSubmission());
                setTimeout(() => cbtEngine.processSubmission(), 3000); 
                return;
            }
            appState.timeLeft--;
            let h = Math.floor(appState.timeLeft / 3600);
            let m = Math.floor((appState.timeLeft % 3600) / 60);
            let s = appState.timeLeft % 60;
            display.innerText = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
            if (appState.timeLeft % 5 === 0) cbtEngine.saveSession();
        }, 1000);
    },

    buildPalette: () => {
        const grid = document.getElementById('palette-grid');
        grid.innerHTML = '';
        for(let i=0; i<appState.currentQuestions.length; i++) {
            const btn = document.createElement('div');
            btn.className = 'status-btn status-not-visited';
            btn.innerText = i + 1;
            btn.id = `pal-btn-${i}`;
            btn.onclick = () => cbtEngine.jumpToQuestion(i);
            grid.appendChild(btn);
        }
        cbtEngine.updatePaletteUI();
    },

    updatePaletteUI: () => {
        let counts = { s0:0, s1:0, s2:0, s3:0, s4:0 };
        for(let i=0; i<appState.currentQuestions.length; i++) {
            const btn = document.getElementById(`pal-btn-${i}`);
            if (!btn) continue;
            const status = appState.responses[i].status;
            counts[`s${status}`]++;

            btn.className = 'status-btn'; 
            if (status === 0) btn.classList.add('status-not-visited');
            if (status === 1) btn.classList.add('status-not-answered');
            if (status === 2) btn.classList.add('status-answered');
            if (status === 3) btn.classList.add('status-marked');
            if (status === 4) btn.classList.add('status-marked-answered');
            
            if (i === appState.currentQuestionIdx) btn.style.boxShadow = "0 0 0 2px #000 inset";
            else btn.style.boxShadow = "none";
        }
        document.getElementById('stat-not-vis').innerText = counts.s0;
        document.getElementById('stat-not-ans').innerText = counts.s1;
        document.getElementById('stat-ans').innerText = counts.s2;
        document.getElementById('stat-mark').innerText = counts.s3;
        document.getElementById('stat-mark-ans').innerText = counts.s4;
    },

    renderQuestion: (idx) => {
        const q = appState.currentQuestions[idx];
        document.getElementById('q-num-display').innerText = idx + 1;
        
        const img = document.getElementById('question-image');
        img.src = q.imageBase64;
        
        const container = document.getElementById('options-container');
        container.innerHTML = '';

        ['A', 'B', 'C', 'D'].forEach(key => {
            const label = document.createElement('label');
            label.className = "flex items-center space-x-4 p-4 border-2 border-gray-300 bg-white rounded-lg hover:bg-blue-50 hover:border-blue-400 cursor-pointer transition-all";
            const isChecked = (appState.responses[idx].option === key) ? "checked" : "";
            
            label.onclick = () => { label.querySelector('input').checked = true; };
            label.innerHTML = `
                <input type="radio" name="option" value="${key}" class="option-radio shrink-0" ${isChecked}>
                <span class="font-bold text-gray-800 text-lg">Option (${key})</span>
            `;
            container.appendChild(label);
        });

        cbtEngine.updatePaletteUI();
    },

    getSelectedOption: () => {
        const checked = document.querySelector('input[name="option"]:checked');
        return checked ? checked.value : null;
    },

    jumpToQuestion: (idx) => {
        if (appState.responses[appState.currentQuestionIdx].status === 0) appState.responses[appState.currentQuestionIdx].status = 1;
        appState.currentQuestionIdx = idx;
        if (appState.responses[idx].status === 0) appState.responses[idx].status = 1;
        cbtEngine.saveSession();
        cbtEngine.renderQuestion(idx);
    },

    saveAndNext: (markForReview = false) => {
        const opt = cbtEngine.getSelectedOption();
        const idx = appState.currentQuestionIdx;
        
        if (opt) appState.responses[idx] = { status: markForReview ? 4 : 2, option: opt };
        else appState.responses[idx] = { status: markForReview ? 3 : 1, option: null };
        cbtEngine.moveToNext();
    },

    markForReviewAndNext: () => cbtEngine.saveAndNext(true),

    clearResponse: () => {
        document.querySelectorAll('.option-radio').forEach(r => r.checked = false);
        appState.responses[appState.currentQuestionIdx] = { status: 1, option: null };
        cbtEngine.saveSession();
        cbtEngine.updatePaletteUI();
    },

    moveToNext: () => {
        if (appState.currentQuestionIdx < appState.currentQuestions.length - 1) cbtEngine.jumpToQuestion(appState.currentQuestionIdx + 1);
        else { cbtEngine.saveSession(); cbtEngine.updatePaletteUI(); }
    },

    confirmSubmit: () => uiModal.show("Submit", "Are you sure you want to submit?", "confirm", () => cbtEngine.processSubmission()),

    processSubmission: async () => {
        clearInterval(appState.timerInterval);
        ui.showLoading("Saving Scorecard...");

        let score = 0, attempted = 0, correct = 0, incorrect = 0;
        for(let i=0; i<appState.currentQuestions.length; i++) {
            const resp = appState.responses[i];
            if (resp.status === 2 || resp.status === 4) {
                attempted++;
                if (resp.option === appState.currentQuestions[i].correctAnswer) { score += 4; correct++; } 
                else { score -= 1; incorrect++; }
            }
        }

        const submissionData = {
            testId: appState.currentTest.id, score, attempted, correct, incorrect,
            responses: appState.responses, submittedAt: new Date().toISOString()
        };

        try {
            if(appState.user) {
                // Standard User submission mapping
                const subCol = collection(db, 'users', appState.user.uid, 'submissions');
                await addDoc(subCol, submissionData);
            }
        } catch (e) { console.error(e); }

        cbtEngine.clearSession();
        document.getElementById('result-test-name').innerText = appState.currentTest.name;
        document.getElementById('result-date').innerText = new Date().toLocaleString();
        document.getElementById('res-score').innerText = score;
        document.getElementById('res-total').innerText = appState.currentQuestions.length;
        document.getElementById('res-attempted').innerText = attempted;
        document.getElementById('res-correct').innerText = correct;
        document.getElementById('res-incorrect').innerText = incorrect;
        document.getElementById('res-unattempted').innerText = appState.currentQuestions.length - attempted;
        document.getElementById('res-accuracy').innerText = attempted > 0 ? Math.round((correct/attempted)*100) + '%' : '0%';

        ui.hideLoading();
        ui.switchView('result-view');
    }
};