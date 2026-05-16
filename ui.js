export const ui = {
    showLoading: (text, subtext = "") => {
        document.getElementById('loading-text').innerText = text;
        document.getElementById('loading-subtext').innerText = subtext;
        document.getElementById('loading-overlay').classList.remove('hidden');
    },
    hideLoading: () => document.getElementById('loading-overlay').classList.add('hidden'),
    switchView: (viewId) => {
        ['dashboard-view', 'cbt-view', 'result-view'].forEach(id => {
            document.getElementById(id).classList.add('hidden');
        });
        document.getElementById(viewId).classList.remove('hidden');
    }
};