import { initializeApp } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-analytics.js";

const firebaseConfig = {
  apiKey: "AIzaSyCK-5o7olCyFZLNQzuKmafed76dxfRhSSQ",
  authDomain: "training-3d31d.firebaseapp.com",
  projectId: "training-3d31d",
  storageBucket: "training-3d31d.firebasestorage.app",
  messagingSenderId: "431076895906",
  appId: "1:431076895906:web:e3db588d1174358ab97bfb",
  measurementId: "G-CHKC05P5RM"
};

const app = initializeApp(firebaseConfig);

isSupported()
  .then((supported) => {
    if (supported) getAnalytics(app);
  })
  .catch(() => {});

export { app };
