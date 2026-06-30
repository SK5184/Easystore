// test_firebase.js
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

// Simple connection test: try to read a small document (or just list collections)
async function test() {
  try {
    const collections = await db.listCollections();
    console.log('✅ Firestore connected. Collections:', collections.map(c=>c.id));
  } catch (e) {
    console.error('❌ Firestore connection error:', e);
  }
}

test();
