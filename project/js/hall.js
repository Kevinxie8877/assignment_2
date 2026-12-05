document.addEventListener('DOMContentLoaded', () => {
  const modal = $('#roomModal');
  const modalTitle = $('#modalTitle');
  const modalInput = $('#modalRoomInput');
  const modalConfirmBtn = $('#modalConfirmBtn');
  const modalCancelBtn = $('#modalCancelBtn');

  let currentAction = null; // 'create' | 'join' | 'spectate'
  let confirmCallback = null;
  let cancelCallback = null;

  function getAlertElements() {
    return {
      alertModal: document.getElementById('alertModal'),
      alertModalTitle: document.getElementById('alertModalTitle'),
      alertModalMessage: document.getElementById('alertModalMessage'),
      alertModalOkBtn: document.getElementById('alertModalOkBtn'),
      alertModalCancelBtn: document.getElementById('alertModalCancelBtn')
    };
  }

  function closeAlert(choice = 'cancel') {
    const { alertModal } = getAlertElements();
    const onConfirm = confirmCallback;
    const onCancel = cancelCallback;

    confirmCallback = null;
    cancelCallback = null;

    if (alertModal) {
      alertModal.classList.remove('active');
      alertModal.setAttribute('aria-hidden', 'true');
    }

    if (choice === 'confirm' && typeof onConfirm === 'function') {
      onConfirm();
    } else if (choice === 'cancel' && typeof onCancel === 'function') {
      onCancel();
    }
  }

  /**
   * 通用提示 / 确认框
   * @param {string} message - 提示内容
   * @param {Function|string} [onConfirmOrTitle] - 传函数为确认回调；传字符串为标题
   * @param {Function|string} [onCancelOrTitle] - 传函数为取消回调；传字符串为标题
   * @param {string} [title] - 自定义标题
   */
  function showAlert(message, onConfirmOrTitle, onCancelOrTitle, title) {
    const {
      alertModal,
      alertModalTitle,
      alertModalMessage,
      alertModalOkBtn,
      alertModalCancelBtn
    } = getAlertElements();

    const hasConfirm = typeof onConfirmOrTitle === 'function';
    const hasCancel = typeof onCancelOrTitle === 'function';

    let resolvedTitle = 'Notice';
    if (hasConfirm) {
      resolvedTitle = (typeof title === 'string' && title)
        ? title
        : ((typeof onCancelOrTitle === 'string' && onCancelOrTitle) ? onCancelOrTitle : 'Confirm');
    } else if (typeof onConfirmOrTitle === 'string') {
      resolvedTitle = onConfirmOrTitle;
    }

    if (!alertModal || !alertModalMessage) {
      if (hasConfirm) {
        if (window.confirm(message)) {
          onConfirmOrTitle();
        } else if (hasCancel) {
          onCancelOrTitle();
        }
      } else {
        window.alert(message);
      }
      return;
    }

    confirmCallback = hasConfirm ? onConfirmOrTitle : null;
    cancelCallback = hasConfirm && hasCancel ? onCancelOrTitle : null;

    if (alertModalTitle) alertModalTitle.textContent = resolvedTitle;
    alertModalMessage.textContent = message;

    if (alertModalCancelBtn) {
      alertModalCancelBtn.style.display = hasConfirm ? '' : 'none';
    }
    if (alertModalOkBtn) {
      alertModalOkBtn.textContent = hasConfirm ? 'Confirm' : 'OK';
    }

    alertModal.classList.add('active');
    alertModal.setAttribute('aria-hidden', 'false');
    alertModalOkBtn?.focus();
  }

  window.showAlert = showAlert;
  window.closeAlert = closeAlert;

  // 在 document 上做事件委托，避免重复绑定且兼容动态/跨类调用
  document.addEventListener('click', (e) => {
    const { alertModal } = getAlertElements();
    if (!alertModal || !alertModal.classList.contains('active')) return;

    if (e.target.closest('#alertModalOkBtn')) {
      e.preventDefault();
      closeAlert('confirm');
      return;
    }

    if (e.target.closest('#alertModalCancelBtn')) {
      e.preventDefault();
      closeAlert('cancel');
      return;
    }

    if (e.target === alertModal) {
      closeAlert('cancel');
    }
  });

  document.addEventListener('keydown', (e) => {
    const { alertModal } = getAlertElements();
    if (!alertModal?.classList.contains('active')) return;
    if (e.key === 'Escape') {
      closeAlert('cancel');
    }
  });

  // 显示房间操作弹窗
  function openModal(actionType, titleText) {
    currentAction = actionType;
    modalTitle.textContent = titleText;
    modalInput.value = '';
    modal.classList.add('active');
    modalInput.focus();
  }

  // 关闭房间操作弹窗
  function closeModal() {
    modal.classList.remove('active');
    currentAction = null;
  }

  // 1. 左侧按钮绑定弹窗逻辑
  $('#btn_create_modal')?.addEventListener('click', () => {
    openModal('create', 'Create Room - Enter Room ID');
  });

  // 2. 弹窗确认按钮逻辑
  modalConfirmBtn?.addEventListener('click', () => {
    const roomId = modalInput.value.trim();
    if (!roomId) {
      showAlert('Please enter a room ID.');
      return;
    }

    if (currentAction === 'create') {
      Gomoku.createRoom(roomId);
    } else if (currentAction === 'join') {
      Gomoku.joinRoom(roomId);
    } else if (currentAction === 'spectate') {
      Gomoku.spectateRoom(roomId);
    }
    console.log(`Action: ${currentAction}, Room ID: ${roomId}`);

    closeModal();
  });

  // 3. 弹窗取消与背景点击关闭
  modalCancelBtn?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  // 4. 右侧房间列表点击按钮直接加入/观战
  const roomContainer = document.getElementById('roomContainer');
  roomContainer?.addEventListener('click', (e) => {
    const card = e.target.closest('.room-card');
    if (!card) return;

    const roomId = card.dataset.roomId;
    if (e.target.classList.contains('action-join-direct')) {
      console.log(`Direct Join Room: ${roomId}`);
      Gomoku.joinRoom(roomId);
    } else if (e.target.classList.contains('action-spectate-direct')) {
      console.log(`Direct Spectate Room: ${roomId}`);
      Gomoku.spectateRoom(roomId);
    }
  });
});