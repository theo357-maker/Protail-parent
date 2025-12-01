// Service Worker - Complexe Scolaire la Colombe
// Version de l'application - À MODIFIER à chaque mise à jour
const APP_VERSION = '3.0.0';
const CACHE_NAME = `colombe-cache-v${APP_VERSION}`;

// Fichiers essentiels à mettre en cache pour le fonctionnement offline
const STATIC_CACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon-72x72.png',
  '/icon-96x96.png',
  '/icon-128x128.png',
  '/icon-144x144.png',
  '/icon-152x152.png',
  '/icon-192x192.png',
  '/icon-384x384.png',
  '/icon-512x512.png'
];

// URLs externes à mettre en cache
const EXTERNAL_CACHE_URLS = [
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.28/jspdf.plugin.autotable.min.js'
];

// --- INSTALLATION DU SERVICE WORKER ---
self.addEventListener('install', (event) => {
  console.log(`🔄 Service Worker installé - Version ${APP_VERSION}`);
  
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE_NAME);
        console.log('📦 Mise en cache des ressources essentielles...');
        
        // Mettre en cache les ressources statiques d'abord
        await cache.addAll(STATIC_CACHE_URLS);
        
        // Mettre en cache les ressources externes
        await Promise.all(
          EXTERNAL_CACHE_URLS.map(url => 
            cache.add(url).catch(err => 
              console.warn(`⚠️ Impossible de mettre en cache ${url}:`, err)
            )
          )
        );
        
        console.log('✅ Toutes les ressources essentielles sont en cache');
        
        // Passer immédiatement à l'état activé
        await self.skipWaiting();
        
      } catch (error) {
        console.error('❌ Erreur lors de l\'installation du cache:', error);
      }
    })()
  );
});

// --- ACTIVATION DU SERVICE WORKER ---
self.addEventListener('activate', (event) => {
  console.log('🚀 Service Worker activé');
  
  event.waitUntil(
    (async () => {
      try {
        // Nettoyer les anciens caches
        const cacheNames = await caches.keys();
        const cacheDeletionPromises = cacheNames.map(cacheName => {
          if (cacheName !== CACHE_NAME) {
            console.log(`🗑️ Suppression de l'ancien cache: ${cacheName}`);
            return caches.delete(cacheName);
          }
        });
        
        await Promise.all(cacheDeletionPromises);
        console.log('✅ Nettoyage des anciens caches terminé');
        
        // Prendre le contrôle de toutes les pages clients immédiatement
        await self.clients.claim();
        console.log('✅ Service Worker contrôle maintenant toutes les pages');
        
      } catch (error) {
        console.error('❌ Erreur lors de l\'activation:', error);
      }
    })()
  );
});

// --- GESTION DES REQUÊTES (FETCH) ---
self.addEventListener('fetch', (event) => {
  const request = event.request;
  
  // Ignorer les requêtes non-GET et certaines requêtes spécifiques
  if (request.method !== 'GET') return;
  
  // Ignorer les requêtes Firebase et certaines API
  if (request.url.includes('/__/') || 
      request.url.includes('chrome-extension://') ||
      request.url.includes('safari-extension://')) {
    return;
  }
  
  event.respondWith(
    (async () => {
      try {
        // Essayer d'abord le cache
        const cachedResponse = await caches.match(request);
        
        if (cachedResponse) {
          console.log(`📦 Ressource servie depuis le cache: ${request.url}`);
          return cachedResponse;
        }
        
        // Sinon, faire la requête réseau
        const networkResponse = await fetch(request);
        
        // Vérifier si la réponse est valide
        if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
          return networkResponse;
        }
        
        // Cloner la réponse pour la mettre en cache
        const responseToCache = networkResponse.clone();
        
        // Ouvrir le cache et mettre à jour
        const cache = await caches.open(CACHE_NAME);
        
        // Mettre en cache uniquement les ressources importantes
        if (shouldCacheRequest(request)) {
          try {
            await cache.put(request, responseToCache);
            console.log(`💾 Ressource mise en cache: ${request.url}`);
          } catch (cacheError) {
            console.warn(`⚠️ Impossible de mettre en cache ${request.url}:`, cacheError);
          }
        }
        
        return networkResponse;
        
      } catch (error) {
        console.log(`🌐 Mode hors ligne - Requête échouée: ${request.url}`);
        
        // Pour les pages HTML, retourner la page d'accueil depuis le cache
        if (request.headers.get('Accept')?.includes('text/html')) {
          const cachedHome = await caches.match('/index.html');
          if (cachedHome) {
            return cachedHome;
          }
        }
        
        // Pour les images, retourner une image de secours
        if (request.url.match(/\.(jpg|jpeg|png|gif|svg)$/i)) {
          return new Response(
            `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">
              <rect width="100" height="100" fill="#f0f0f0"/>
              <text x="50" y="50" text-anchor="middle" dy=".3em" font-family="Arial" font-size="10" fill="#666">
                Image non disponible
              </text>
            </svg>`,
            { headers: { 'Content-Type': 'image/svg+xml' } }
          );
        }
        
        // Pour tout le reste, retourner une réponse d'erreur
        return new Response('Ressource non disponible en mode hors ligne', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain' }
        });
      }
    })()
  );
});

// Fonction pour déterminer quelles requêtes mettre en cache
function shouldCacheRequest(request) {
  const url = request.url;
  
  // Mettre en cache les ressources importantes
  if (url.match(/\.(css|js|json|png|jpg|jpeg|gif|svg|ico|webp|woff|woff2|ttf|eot)$/i)) {
    return true;
  }
  
  // Mettre en cache les pages HTML
  if (request.headers.get('Accept')?.includes('text/html')) {
    return true;
  }
  
  return false;
}

// --- GESTION DES MESSAGES ---
self.addEventListener('message', (event) => {
  const data = event.data;
  
  if (!data) return;
  
  switch (data.type) {
    case 'SKIP_WAITING':
      console.log('⏩ Sauter l\'attente - activation immédiate');
      self.skipWaiting();
      break;
      
    case 'GET_VERSION':
      console.log('📋 Demande de version');
      event.ports[0]?.postMessage({
        version: APP_VERSION,
        cacheName: CACHE_NAME
      });
      break;
      
    case 'CLEAR_CACHE':
      console.log('🧹 Demande de nettoyage du cache');
      caches.delete(CACHE_NAME)
        .then(() => {
          event.ports[0]?.postMessage({ success: true });
        })
        .catch(error => {
          event.ports[0]?.postMessage({ success: false, error: error.message });
        });
      break;
      
    case 'TEST_NOTIFICATION':
      console.log('🔔 Test de notification demandé');
      showTestNotification(data.title || 'Test', data.body || 'Ceci est une notification de test');
      break;
  }
});

// --- SYNCHRONISATION EN ARRIÈRE-PLAN ---
self.addEventListener('sync', (event) => {
  console.log(`🔄 Événement de synchronisation: ${event.tag}`);
  
  switch (event.tag) {
    case 'sync-data':
      event.waitUntil(syncPendingData());
      break;
      
    case 'sync-notifications':
      event.waitUntil(syncNotifications());
      break;
      
    default:
      console.log(`⚠️ Tag de synchronisation inconnu: ${event.tag}`);
  }
});

async function syncPendingData() {
  console.log('🔄 Synchronisation des données en attente...');
  
  // Ici vous pouvez implémenter la synchronisation des données
  // Par exemple, envoyer des données mises en cache localement
  
  try {
    // Récupérer les données mises en cache localement
    const cache = await caches.open('pending-data');
    const keys = await cache.keys();
    
    for (const request of keys) {
      const response = await cache.match(request);
      if (response) {
        const data = await response.json();
        
        // Essayer d'envoyer les données au serveur
        try {
          const syncResponse = await fetch(request.url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(data)
          });
          
          if (syncResponse.ok) {
            // Supprimer du cache si synchronisation réussie
            await cache.delete(request);
            console.log(`✅ Données synchronisées: ${request.url}`);
          }
        } catch (error) {
          console.warn(`⚠️ Échec de synchronisation pour ${request.url}:`, error);
        }
      }
    }
    
    console.log('✅ Synchronisation des données terminée');
    
  } catch (error) {
    console.error('❌ Erreur lors de la synchronisation:', error);
  }
}

async function syncNotifications() {
  console.log('🔄 Synchronisation des notifications...');
  // Logique de synchronisation des notifications
}

// --- GESTION DES NOTIFICATIONS PUSH ---

// Configuration Firebase pour les notifications
const firebaseConfig = {
  apiKey: "AIzaSyBn7VIddclO7KtrXb5sibCr9SjVLjOy-qI",
  authDomain: "theo1d.firebaseapp.com",
  projectId: "theo1d",
  storageBucket: "theo1d.firebasestorage.app",
  messagingSenderId: "269629842962",
  appId: "1:269629842962:web:a80a12b04448fe1e595acb",
  measurementId: "G-TNSG1XFMDZ"
};

// Importation dynamique de Firebase Messaging
let messaging = null;

// Charger Firebase Messaging de manière asynchrone
(async () => {
  try {
    // Importer Firebase
    importScripts('https://www.gstatic.com/firebasejs/9.22.1/firebase-app-compat.js');
    importScripts('https://www.gstatic.com/firebasejs/9.22.1/firebase-messaging-compat.js');
    
    // Initialiser Firebase
    firebase.initializeApp(firebaseConfig);
    messaging = firebase.messaging();
    
    console.log('✅ Firebase Messaging initialisé dans le Service Worker');
    
    // Configurer le gestionnaire de messages en arrière-plan
    messaging.onBackgroundMessage((payload) => {
      console.log('📱 Message reçu en arrière-plan:', payload);
      handleBackgroundMessage(payload);
    });
    
  } catch (error) {
    console.error('❌ Erreur initialisation Firebase Messaging:', error);
  }
})();

// Gestionnaire de messages en arrière-plan
function handleBackgroundMessage(payload) {
  const notificationTitle = payload.notification?.title || 'CS la Colombe';
  const notificationBody = payload.notification?.body || 'Nouvelle notification';
  const notificationData = payload.data || {};
  
  // Options de notification
  const notificationOptions = {
    body: notificationBody,
    icon: '/icon-192x192.png',
    badge: '/icon-72x72.png',
    tag: notificationData.type || 'general',
    data: notificationData,
    timestamp: Date.now(),
    requireInteraction: true,
    vibrate: [200, 100, 200],
    actions: [
      {
        action: 'open',
        title: 'Ouvrir',
        icon: '/icon-72x72.png'
      },
      {
        action: 'dismiss',
        title: 'Ignorer',
        icon: '/icon-72x72.png'
      }
    ]
  };
  
  // Ajouter une image si disponible
  if (notificationData.image) {
    notificationOptions.image = notificationData.image;
  }
  
  // Afficher la notification
  self.registration.showNotification(notificationTitle, notificationOptions)
    .then(() => {
      console.log('✅ Notification affichée avec succès');
      
      // Envoyer un message à toutes les pages clientes
      self.clients.matchAll().then(clients => {
        clients.forEach(client => {
          client.postMessage({
            type: 'NOTIFICATION_RECEIVED',
            payload: payload
          });
        });
      });
    })
    .catch(error => {
      console.error('❌ Erreur affichage notification:', error);
    });
}

// Gestionnaire de clics sur les notifications
self.addEventListener('notificationclick', (event) => {
  console.log('🔔 Notification cliquée:', event.notification);
  
  const notification = event.notification;
  const action = event.action;
  const notificationData = notification.data || {};
  
  // Fermer la notification
  notification.close();
  
  // Déterminer l'URL à ouvrir en fonction du type de notification
  let urlToOpen = '/';
  
  switch (notificationData.type) {
    case 'new_grade':
      urlToOpen = '/#grades';
      break;
    case 'new_incident':
      urlToOpen = '/#presence-incidents';
      break;
    case 'new_homework':
      urlToOpen = '/#homework';
      break;
    case 'new_primary_grade':
      urlToOpen = '/#primary-grades';
      break;
    case 'payment_reminder':
      urlToOpen = '/#payments';
      break;
    case 'important_message':
      urlToOpen = '/#communication';
      break;
    case 'attendance_update':
      urlToOpen = '/#presence-incidents';
      break;
    default:
      urlToOpen = '/#dashboard';
  }
  
  // Ajouter des paramètres supplémentaires si disponibles
  if (notificationData.childMatricule) {
    urlToOpen += `?child=${notificationData.childMatricule}`;
  }
  
  // Gérer les actions
  if (action === 'open' || !action) {
    event.waitUntil(
      (async () => {
        // Chercher toutes les pages clientes
        const clients = await self.clients.matchAll({
          type: 'window',
          includeUncontrolled: true
        });
        
        // Vérifier si une page est déjà ouverte
        for (const client of clients) {
          if (client.url.includes(self.location.origin) && 'focus' in client) {
            // Naviguer vers l'URL et donner le focus
            await client.navigate(urlToOpen);
            return client.focus();
          }
        }
        
        // Sinon, ouvrir une nouvelle fenêtre
        if (self.clients.openWindow) {
          return self.clients.openWindow(urlToOpen);
        }
      })()
    );
  } else if (action === 'dismiss') {
    console.log('Notification ignorée');
    // Vous pourriez enregistrer des statistiques ici
  }
});

// Gestionnaire de fermeture des notifications
self.addEventListener('notificationclose', (event) => {
  console.log('🔔 Notification fermée:', event.notification);
  const notificationData = event.notification.data || {};
  
  // Enregistrer des statistiques ou effectuer d'autres actions
  // Par exemple, marquer la notification comme lue dans une base de données
});

// Fonction utilitaire pour afficher des notifications de test
function showTestNotification(title, body) {
  const options = {
    body: body,
    icon: '/icon-192x192.png',
    badge: '/icon-72x72.png',
    tag: 'test-notification',
    data: {
      type: 'test',
      timestamp: Date.now()
    },
    requireInteraction: true
  };
  
  self.registration.showNotification(title, options)
    .then(() => console.log('✅ Notification de test affichée'))
    .catch(error => console.error('❌ Erreur notification test:', error));
}

// --- GESTION DES PUSH SUBSCRIPTIONS ---
self.addEventListener('pushsubscriptionchange', (event) => {
  console.log('🔄 Abonnement push modifié');
  
  event.waitUntil(
    (async () => {
      try {
        const subscription = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array('BFc44CIL4VykUiY8_17s_HbUm5pRqhNhlFcy35H0XKuyFIq-2472MTfMZBfKMxW81DCHTkRB4xy_WaH-f3Ik2TM')
        });
        
        console.log('✅ Nouvel abonnement push créé:', subscription);
        
        // Envoyer le nouvel abonnement au serveur
        await fetch('/api/update-subscription', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscription })
        });
        
      } catch (error) {
        console.error('❌ Erreur mise à jour abonnement push:', error);
      }
    })()
  );
});

// Fonction utilitaire pour convertir la clé VAPID
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding)
    .replace(/\-/g, '+')
    .replace(/_/g, '/');
  
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  
  return outputArray;
}

// --- GESTION DES INSTALLATIONS ---
self.addEventListener('appinstalled', (event) => {
  console.log('✅ Application installée avec succès');
  
  // Envoyer un événement aux pages clientes
  self.clients.matchAll().then(clients => {
    clients.forEach(client => {
      client.postMessage({
        type: 'APP_INSTALLED',
        timestamp: Date.now()
      });
    });
  });
});

// --- GESTION DES PAIEMENTS ---
self.addEventListener('paymentrequest', (event) => {
  console.log('💰 Demande de paiement reçue');
  
  // Vous pourriez implémenter la gestion des paiements ici
  // Pour l'instant, nous retournons simplement un succès
  event.respondWith({
    methodName: 'basic-card',
    details: {
      billingAddress: {
        addressLine: [''],
        city: '',
        country: 'CI',
        dependentLocality: '',
        languageCode: '',
        organization: '',
        phone: '',
        postalCode: '',
        recipient: '',
        region: '',
        sortingCode: ''
      },
      cardNumber: '•••• •••• •••• ••••',
      cardSecurityCode: '•••',
      cardholderName: '',
      expiryMonth: 'MM',
      expiryYear: 'YYYY'
    }
  });
});

// --- FONCTIONS UTILITAIRES ---

// Vérifier la connectivité
function checkConnectivity() {
  return fetch('/api/health', { method: 'HEAD', cache: 'no-store' })
    .then(() => true)
    .catch(() => false);
}

// Synchroniser périodiquement
setInterval(() => {
  if (navigator.onLine) {
    syncPendingData().catch(console.error);
  }
}, 5 * 60 * 1000); // Toutes les 5 minutes

console.log('🎉 Service Worker chargé avec succès!');