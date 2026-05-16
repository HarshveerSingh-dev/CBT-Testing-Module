export const uiModal = {
    show: (title, message, type = 'alert', onConfirm = null) => {
        document.getElementById('modal-title').innerText = title;
        document.getElementById('modal-message').innerText = message;
        const actions = document.getElementById('modal-actions');
        actions.innerHTML = '';

        if (type === 'confirm') {
            const cancelBtn = document.createElement('button');
            cancelBtn.className = 'px-4 py-2 bg-gray-200 text-gray-800 rounded hover:bg-gray-300 font-semibold';
            cancelBtn.innerText = 'Cancel';
            cancelBtn.onclick = () => uiModal.hide();
            
            const confirmBtn = document.createElement('button');
            confirmBtn.className = 'px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 font-semibold';
            confirmBtn.innerText = 'Confirm';
            confirmBtn.onclick = () => {
                uiModal.hide();
                if (onConfirm) onConfirm();
            };
            actions.appendChild(cancelBtn);
            actions.appendChild(confirmBtn);
        } else {
            const okBtn = document.createElement('button');
            okBtn.className = 'px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 font-semibold';
            okBtn.innerText = 'OK';
            okBtn.onclick = () => uiModal.hide();
            actions.appendChild(okBtn);
        }
        document.getElementById('custom-modal').classList.remove('hidden');
    },
    hide: () => document.getElementById('custom-modal').classList.add('hidden')
};