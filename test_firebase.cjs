// test_firebase.cjs
const firebase = require('firebase/compat/app');
require('firebase/compat/auth');
require('firebase/compat/firestore');

const firebaseConfig = {
  apiKey: "AIzaSyAR4UtjdkaHfY553mBtwydo8TWh24pxCv0",
  authDomain: "ev-store-d2ff5.firebaseapp.com",
  projectId: "ev-store-d2ff5",
  storageBucket: "ev-store-d2ff5.firebasestorage.app",
  messagingSenderId: "400999761763",
  appId: "1:400999761763:web:00f8826270a8fafd63f556",
  measurementId: "G-R08PF0B47H"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

(async () => {
  try {
    // Try fetching a single document from a collection that likely exists (e.g., "users")
    const snap = await db.collection('users').limit(1).get();
    if (snap.empty) {
      console.log('✅ Firestore connected – collection "users" exists but is empty.');
    } else {
      console.log('✅ Firestore connected – fetched a document from "users" collection.');
    }
  } catch (e) {
    console.error('❌ Firestore connection error:', e);
  }
})();
