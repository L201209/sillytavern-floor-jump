import { showMoreMessages } from '../../../../script.js';

const { eventSource, eventTypes } = SillyTavern.getContext();
const highlightClass = 'st-floor-jump-highlight';
const positionKey = 'st-floor-jump.position';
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

function createJumpIcon() {
    const icon = document.createElement('span');
    icon.className = 'fa-solid fa-hashtag';
    icon.setAttribute('aria-hidden', 'true');
    return icon;
}

function addMenuItem(onClick) {
    const item = document.createElement('div');
    item.className = 'list-group-item flex-container flexGap5';
    item.setAttribute('role', 'button');
    item.setAttribute('aria-haspopup', 'dialog');
    item.tabIndex = 0;

    const icon = createJumpIcon();
    icon.classList.add('extensionsMenuExtensionButton');
    const label = document.createElement('span');
    label.textContent = '楼层跳转';
    item.append(icon, label);
    item.addEventListener('click', onClick);
    item.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (!event.repeat) item.click();
        }
    });
    document.getElementById('extensionsMenu')?.append(item);
}

function addFloatingButton(onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'st-floor-jump-floating';
    button.title = '楼层跳转（可拖动）';
    button.setAttribute('aria-label', '楼层跳转');
    button.setAttribute('aria-haspopup', 'dialog');
    const icon = createJumpIcon();
    button.append(icon);
    document.body.append(button);

    let position;
    let gesture;
    let suppressClick = false;

    function place(x, y) {
        const margin = 8;
        const viewport = document.documentElement;
        const maxX = viewport.clientWidth - button.offsetWidth - margin;
        const maxY = viewport.clientHeight - button.offsetHeight - margin;
        const left = Math.max(margin, Math.min(x, maxX));
        const top = Math.max(margin, Math.min(y, maxY));
        button.style.left = `${left}px`;
        button.style.top = `${top}px`;
        button.classList.add('st-floor-jump-positioned');
        return { x: left, y: top };
    }

    try {
        const saved = JSON.parse(localStorage.getItem(positionKey));
        if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) {
            position = saved;
            place(position.x, position.y);
        }
    } catch {
        // Use the default position if storage is unavailable or invalid.
    }

    button.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0 || gesture) return;
        suppressClick = false;
        const { left, top } = button.getBoundingClientRect();
        gesture = {
            id: event.pointerId, x: event.clientX, y: event.clientY, left, top, moved: false,
        };
        button.setPointerCapture(event.pointerId);
    });

    window.addEventListener('pointermove', event => {
        if (gesture?.id !== event.pointerId) return;
        const dx = event.clientX - gesture.x;
        const dy = event.clientY - gesture.y;
        if (!gesture.moved && Math.hypot(dx, dy) < 5) return;
        gesture.moved = true;
        button.classList.add('st-floor-jump-dragging');
        position = place(gesture.left + dx, gesture.top + dy);
    });

    function finishDrag(event) {
        if (gesture?.id !== event.pointerId) return;
        const moved = gesture.moved;
        const tapped = !moved && event.type === 'pointerup' && event.pointerType === 'touch';
        suppressClick = moved || tapped;
        gesture = undefined;
        button.classList.remove('st-floor-jump-dragging');
        if (tapped) onClick();
        if (!moved) return;

        try {
            localStorage.setItem(positionKey, JSON.stringify(position));
        } catch {
            // The button remains draggable without storage.
        }
    }

    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    button.addEventListener('lostpointercapture', finishDrag);
    button.addEventListener('click', event => {
        if (!suppressClick || (event.detail === 0 && !event.pointerType)) onClick();
        suppressClick = false;
    });
    window.addEventListener('resize', () => {
        if (position) place(position.x, position.y);
    });
}

eventSource.on(eventTypes.APP_INITIALIZED, () => {
    let jumping = false;
    async function onClick() {
        if (jumping) return;
        jumping = true;
        try {
            await jumpToFloor();
        } catch (error) {
            console.error('[楼层跳转]', error);
            toastr.error('楼层跳转失败，请重试。');
        } finally {
            jumping = false;
        }
    }

    addMenuItem(onClick);
    addFloatingButton(onClick);
});
