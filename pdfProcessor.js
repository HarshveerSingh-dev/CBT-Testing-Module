import { db, collection, addDoc, setDoc, doc } from './firebase.js';
import { appState } from './state.js';
import { ui } from './ui.js';
import { uiModal } from './modal.js';

// Setup Worker
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// todo new added 
// NEW: Extract answers dynamically from the Answer Key PDF
const extractAnswerKey = async (file) => {
    try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
        let fullText = "";

        // Extract text from all pages
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            const pageText = textContent.items.map(item => item.str).join(" ");
            fullText += pageText + "\n";
        }

        const answerMap = {};
        
        // Regex to match formats like "1. A", "1-A", "1 : A"
        // \b(\d+)   : Captures question number
        // \s*[.\-:] : Matches separator (. or - or :) with optional spaces
        // \s*([A-D])\b : Captures A, B, C, or D (case-insensitive)
        const regex = /\b(\d+)\s*[.\-:]\s*([A-D])\b/gi;
        let match;
        
        while ((match = regex.exec(fullText)) !== null) {
            const qNum = parseInt(match[1]);
            const ans = match[2].toUpperCase();
            answerMap[qNum] = ans;
        }

        return answerMap;
    } catch (error) {
        console.error("Error parsing answer key:", error);
        return {};
    }
};

// todo upto here
export const handlePDFUpload = async (refreshCallback) => {
    const fileInput = document.getElementById('pdf-upload');
    const answerKeyInput = document.getElementById('answerkey-upload'); // NEW
    const nameInput = document.getElementById('new-test-name');
    const durInput = document.getElementById('new-test-duration');

    // Validation Check for both PDFs
    if (!fileInput.files.length || !answerKeyInput.files.length || !nameInput.value) {
        uiModal.show("Error", "Provide a test name, select a Questions PDF, and select an Answer Key PDF.");
        return;
    }

    ui.showLoading("Processing Answer Key...", "Extracting correct answers automatically.");
    
    // NEW: Extract and Validate the Answer Key
    const answerMap = await extractAnswerKey(answerKeyInput.files[0]);
    if (Object.keys(answerMap).length === 0) {
        ui.hideLoading();
        uiModal.show("Error", "Could not extract answers from the Answer Key PDF.\nEnsure the format matches '1. A' or '2-B'.");
        return;
    }
    
    // Debugging Requirement
    console.log("Extracted Answer Map:", answerMap);

    ui.showLoading("Rendering PDF to Images...", "This utilizes local Canvas API. It may take a minute for large files.");
    
    try {
        const file = fileInput.files[0];
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
        
        const extractedImages = [];
        let globalQNum = 1;

        // Iterate pages and perform spatial slicing
        for (let i = 1; i <= pdf.numPages; i++) {
            ui.showLoading("Rendering PDF to Images...", `Processing Page ${i} of ${pdf.numPages}`);
            
            const page = await pdf.getPage(i);
            const viewport = page.getViewport({ scale: 1.5 }); // High-res for equations
            
            const canvas = document.createElement('canvas');
            canvas.width = viewport.width; canvas.height = viewport.height;
            const ctx = canvas.getContext('2d');
            await page.render({ canvasContext: ctx, viewport }).promise;

            const textContent = await page.getTextContent();
            let markers = [];

            for (let item of textContent.items) {
                const text = item.str.trim();
                const match = text.match(/^(?:Q\.?\s*|Question\s+)?(\d+)[\.\)\:\-]/i);
                const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);

                if (match && x < viewport.width * 0.4) { 
                    markers.push({ num: parseInt(match[1]), y: y });
                }
            }

            markers.sort((a,b) => a.y - b.y);
            
            let validMarkers = [];
            for(let m of markers) {
                if(validMarkers.length === 0 || Math.abs(validMarkers[validMarkers.length-1].y - m.y) > 40) {
                    validMarkers.push(m);
                }
            }

            for (let j = 0; j < validMarkers.length; j++) {
                const currentY = validMarkers[j].y;
                const nextY = validMarkers[j+1] ? validMarkers[j+1].y : viewport.height - 40;
                
                let startCrop = Math.max(0, currentY - 30);
                let endCrop = nextY - 10;
                let cropHeight = endCrop - startCrop;

                if(cropHeight < 50) continue;

                const cropCanvas = document.createElement('canvas');
                cropCanvas.width = viewport.width;
                cropCanvas.height = cropHeight;
                const cCtx = cropCanvas.getContext('2d');
                
                cCtx.fillStyle = "#ffffff"; 
                cCtx.fillRect(0, 0, cropCanvas.width, cropCanvas.height);
                
                cCtx.drawImage(canvas, 0, startCrop, viewport.width, cropHeight, 0, 0, viewport.width, cropHeight);
                
                const base64 = cropCanvas.toDataURL('image/jpeg', 0.6);
                
                extractedImages.push({
                    qNum: globalQNum++,
                    imageBase64: base64
                });
            }
        }

        if (extractedImages.length === 0) {
            ui.hideLoading();
            uiModal.show("Slicing Failed", "No standard question numbers detected on the left side of pages.");
            return;
        }

        ui.showLoading("Saving to Cloud...", "Uploading sliced images and mapping correct answers.");

        const testsCol = collection(db, 'tests');
        const newTestDoc = await addDoc(testsCol, {
            name: nameInput.value,
            duration: parseInt(durInput.value) || 180,
            createdAt: new Date().toISOString(),
            authorId: appState.user.uid,
            totalQuestions: extractedImages.length
        });

        const dynamicQuestionsColName = `questions_${newTestDoc.id}`;
        const questionsCol = collection(db, dynamicQuestionsColName);
        
        for(const q of extractedImages) {
            await setDoc(doc(questionsCol, q.qNum.toString()), {
                questionNumber: q.qNum,
                imageBase64: q.imageBase64,
                // NEW: Use extracted answer map instead of hardcoded "A"
                correctAnswer: answerMap[q.qNum] || null 
            });
        }

        fileInput.value = ''; 
        answerKeyInput.value = ''; // Reset new input
        nameInput.value = '';
        
        if(refreshCallback) refreshCallback();
        
        ui.hideLoading();
        uiModal.show("Success", `Test created! Successfully mapped answers and sliced ${extractedImages.length} image regions.`);

    } catch (err) {
        console.error("Pipeline Error:", err);
        ui.hideLoading();
        uiModal.show("Error", "Failed to process PDFs or upload images.");
    }
};