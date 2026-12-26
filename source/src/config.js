// Playing online needs no server of our own. Free public message servers introduce players to each other,
// then the games connect directly where they can. Everything sent through them is encrypted.
const local = location.hostname === 'localhost';
export const BROKERS = local ? ['ws://localhost:9001', 'ws://localhost:9002'] : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
export const ICE = local ? [] : [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
// Only the hosted copy goes online. Previews and the offline copy stay single-player.
export const ONLINE = !!(document.querySelector('link[rel=manifest]') && window.crypto?.subtle && window.WebSocket);
