/* ============================================================
   EasyStore.Scanner — Barcode scanner module (Html5Qrcode)
   ============================================================ */
window.EasyStore = window.EasyStore || {};

EasyStore.Scanner = (function () {
  'use strict';

  let _scanner = null;
  let _scanning = false;
  let _callback = null;

  function open(onScanCallback) {
    if (typeof onScanCallback !== 'function') {
      console.error('Scanner.open: callback required');
      return;
    }
    _callback = onScanCallback;
    const modal = document.getElementById('scanner-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    _startCamera();
  }

  async function _startCamera() {
    try {
      if (_scanner) {
        try { await _scanner.stop(); } catch (e) {}
        try { _scanner.clear(); } catch (e) {}
        _scanner = null;
      }
      _scanner = new Html5Qrcode('scanner-reader');
      _scanning = true;
      await _scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 250, height: 150 },
          aspectRatio: 1.5,
          formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.QR_CODE
          ]
        },
        _onScanSuccess,
        _onScanError
      );
    } catch (err) {
      console.error('Scanner._startCamera:', err);
      _scanning = false;
      if (err.name === 'NotAllowedError' || (typeof err === 'string' && err.includes('Permission'))) {
        EasyStore.Utils.showToast('Camera permission denied. Please allow camera access.', 'error');
      } else if (err.name === 'NotFoundError' || (typeof err === 'string' && err.includes('No camera'))) {
        EasyStore.Utils.showToast('No camera found on this device.', 'error');
      } else {
        EasyStore.Utils.showToast('Could not start camera. Please try again.', 'error');
      }
      close();
    }
  }

  function _onScanSuccess(decodedText) {
    if (!_scanning) return;
    _scanning = false;
    if (_callback) _callback(decodedText);
    close();
  }

  function _onScanError() { /* fires on every non-match frame — intentionally empty */ }

  async function close() {
    _scanning = false;
    const modal = document.getElementById('scanner-modal');
    if (modal) modal.classList.add('hidden');
    if (_scanner) {
      try { await _scanner.stop(); } catch (e) {}
      try { _scanner.clear(); } catch (e) {}
      _scanner = null;
    }
    _callback = null;
  }

  function init() {
    document.getElementById('scanner-close')?.addEventListener('click', close);
  }

  function render() { /* Scanner has no standalone page */ }

  return { init, render, open, close };
})();
