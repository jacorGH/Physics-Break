// Local PeerJS signalling server for the two-player test (p2p_two_players.py).
// npm install   (once, in this folder)   then:   node peer-server.js
const { PeerServer } = require('peer');
PeerServer({ port: 9000, path: '/myapp', host: '127.0.0.1' }, () => console.log('peer server up on 127.0.0.1:9000/myapp'));
