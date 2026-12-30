const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceKey) {
    console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
}
const supabase = createClient(supabaseUrl, serviceKey);

async function run() {
    const s1 = 11403; // FEdiPorInst29374
    const s2 = 11404; // FEdiPorInst28263
    
    console.log("Checking comments with service role key:");
    const { data: c1 } = await supabase.from('Comentarios').select('*').eq('servicio_id', s1);
    console.log(`Comentarios for ${s1}:`, c1);

    const { data: c2 } = await supabase.from('Comentarios').select('*').eq('servicio_id', s2);
    console.log(`Comentarios for ${s2}:`, c2);

    // Let's also check other recent comments to see structure
    const { data: recentC } = await supabase.from('Comentarios').select('*').order('id', { ascending: false }).limit(5);
    console.log("Recent 5 comentarios in DB:", JSON.stringify(recentC, null, 2));
}

run();
