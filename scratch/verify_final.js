const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceKey) {
    console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
}
const supabase = createClient(supabaseUrl, serviceKey);

async function check() {
    const { data: s } = await supabase
        .from('Servicios')
        .select('id, consecutivo, sharepoint_uid, created_at')
        .in('consecutivo', ['FEdiPorInst29374', 'FEdiPorInst28263']);
        
    console.log("Services status:", s);

    const { data: c } = await supabase
        .from('Comentarios')
        .select('id, servicio_id, documentos')
        .in('servicio_id', [11403, 11404]);
    console.log("Comments status:", c);
}

check();
