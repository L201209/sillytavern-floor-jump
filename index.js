import { showMoreMessages } from '../../../../script.js';

const { eventSource, eventTypes } = SillyTavern.getContext();
const highlightClass = 'st-floor-jump-highlight';
let highlightTimer;

function isSameChat(original, current) {
    return original.chatId === current.chatId
        && original.characterId === current.characterId
        && original.groupId === current.groupId;
}

async function jumpToFloor() {
    const original = SillyTavern.getContext();
    if (original.chatId == null || !original.chat.length) {
        toastr.info('请先打开有消息的聊天。');
        return;
    }

    const input = await original.Popup.show.input(
        '楼层跳转',
        `请输入楼层号（#0 至 #${original.chat.length - 1}）。`,
        '',
        { okButton: '跳转', cancelButton: '取消' },
    );
    if (input === null) return;

    const current = SillyTavern.getContext();
    if (!isSameChat(original, current)) {
        toastr.info('聊天已切换，请重新选择楼层。');
        return;
    }

    const digits = input.normalize('NFKC').trim().replace(/^#\s*/, '');
    const floor = Number(digits);
    if (!/^\d+$/.test(digits) || !Number.isSafeInteger(floor) || floor >= current.chat.length) {
        toastr.warning(current.chat.length
            ? `请输入 #0 至 #${current.chat.length - 1} 之间的楼层号。`
            : '当前聊天没有消息。');
        return;
    }

    const chat = document.getElementById('chat');
    const selector = `:scope > .mes[mesid="${floor}"]`;
    if (!chat.querySelector(selector)) {
        const firstMessage = chat.querySelector(':scope > .mes[mesid]');
        const firstFloor = firstMessage ? Number(firstMessage.getAttribute('mesid')) : current.chat.length;
        if (floor < firstFloor) await showMoreMessages(firstFloor - floor);
    }

    if (!isSameChat(original, SillyTavern.getContext())) return;
    const message = chat.querySelector(selector);
    if (!message || !message.getClientRects().length) {
        toastr.warning(`当前无法定位 #${floor}。`);
        return;
    }

    clearTimeout(highlightTimer);
    chat.querySelector(`.${highlightClass}`)?.classList.remove(highlightClass);
    message.classList.add(highlightClass);
    message.scrollIntoView({ block: 'start', behavior: 'instant' });
    highlightTimer = setTimeout(() => message.classList.remove(highlightClass), 2200);
}

eventSource.on(eventTypes.APP_INITIALIZED, () => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'list-group-item st-floor-jump-button';
    button.textContent = '楼层跳转';
    button.addEventListener('click', async () => {
        button.disabled = true;
        try {
            await jumpToFloor();
        } catch (error) {
            console.error('[楼层跳转]', error);
            toastr.error('楼层跳转失败，请重试。');
        } finally {
            button.disabled = false;
        }
    });
    document.getElementById('extensionsMenu').append(button);
});
