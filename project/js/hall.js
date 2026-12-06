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
   * alert
   * @param {string} message
   * @param {Function|string} [onConfirmOrTitle] - enter call
   * @param {Function|string} [onCancelOrTitle] - cancel call
   * @param {string} [title] - title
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

  function openModal(actionType, titleText) {
    currentAction = actionType;
    modalTitle.textContent = titleText;
    modalInput.value = '';
    modal.classList.add('active');
    modalInput.focus();
  }

  function closeModal() {
    modal.classList.remove('active');
    currentAction = null;
  }

  $('#btn_create_modal')?.addEventListener('click', () => {
    openModal('create', 'Create Room - Enter Room ID');
  });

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

  // 3. cancel the window
  modalCancelBtn?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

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