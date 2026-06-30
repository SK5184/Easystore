/**
 * EasyStore EV — Firebase Configuration
 * ======================================
 * 
 * INSTRUCTIONS:
 * 1. Go to https://console.firebase.google.com
 * 2. Create a project (or select an existing one)
 * 3. Add a Web app to get your config
 * 4. Replace the placeholder values below with your actual Firebase config
 * 5. Enable Authentication (Email/Password) in the Firebase console
 * 6. Enable Cloud Firestore in the Firebase console
 */

// ============================================================
//  🔥 PASTE YOUR FIREBASE CONFIG HERE — replace every value
// ============================================================
const firebaseConfig = {
  apiKey: "AIzaSyAR4UtjdkaHfY553mBtwydo8TWh24pxCv0",
  authDomain: "ev-store-d2ff5.firebaseapp.com",
  projectId: "ev-store-d2ff5",
  storageBucket: "ev-store-d2ff5.firebasestorage.app",
  messagingSenderId: "400999761763",
  appId: "1:400999761763:web:00f8826270a8fafd63f556",
  measurementId: "G-R08PF0B47H"
};
// ============================================================

// Initialize Firebase App
firebase.initializeApp(firebaseConfig);

// Initialize Firebase Authentication
const auth = firebase.auth();

// Initialize Cloud Firestore
const db = firebase.firestore();

// Enable offline persistence so the app works without network.
// synchronizeTabs: true allows multiple browser tabs to share the cache.
db.enablePersistence({ synchronizeTabs: true }).catch(function (err) {
  if (err.code === 'failed-precondition') {
    // Multiple tabs open — persistence can only be enabled in one tab at a time.
    console.warn(
      'Firestore persistence failed: Multiple tabs are open. ' +
      'Offline support is only active in the first tab.'
    );
  } else if (err.code === 'unimplemented') {
    // The current browser does not support all of the features required.
    console.warn(
      'Firestore persistence failed: This browser does not support offline persistence.'
    );
  } else {
    console.warn('Firestore persistence failed:', err);
  }
});

console.log('%c[EasyStore] Firebase initialized', 'color:#4caf50;font-weight:bold');
