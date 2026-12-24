const token = process.env.WHATSAPP_PERMANENT_TOKEN;
if (!token) {
  console.error('Falta WHATSAPP_PERMANENT_TOKEN');
  process.exit(1);
}
const wabaId = "2376054559587331";

fetch(`https://graph.facebook.com/v17.0/${wabaId}/message_templates`, {
  method: 'GET',
  headers: {
    'Authorization': `Bearer ${token}`
  }
})
.then(r => r.json())
.then(data => {
  if (data.data) {
    const templates = data.data.filter(t => t.components.some(c => c.type === 'BODY' && c.text.includes('Mi nombre es')));
    console.log(JSON.stringify(templates.map(t => ({ name: t.name, language: t.language, components: t.components })), null, 2));
  } else {
    console.log(data);
  }
})
.catch(console.error);
