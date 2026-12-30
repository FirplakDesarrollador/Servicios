const token = process.env.WHATSAPP_PERMANENT_TOKEN;
if (!token) {
  console.error('Falta WHATSAPP_PERMANENT_TOKEN');
  process.exit(1);
}
const phoneId = "1248348921691642";

fetch(`https://graph.facebook.com/v17.0/${phoneId}?fields=name_status,quality_rating,status,messaging_limit_tier`, {
  method: 'GET',
  headers: {
    'Authorization': `Bearer ${token}`
  }
})
.then(r => r.json())
.then(data => console.log(JSON.stringify(data, null, 2)))
.catch(console.error);
