const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!supabaseUrl || !supabaseKey) {
    console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY');
    process.exit(1);
}
const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
    const { data: tables, error: errTables } = await supabase
        .from('Formulario_Cliente')
        .select('*')
        .eq('consecutivo', 'FEdiPorInst54568');
        
    console.log("Formulario_Cliente FEdiPorInst54568:", JSON.stringify(tables, null, 2));

    const { data: other, error: errOther } = await supabase
        .from('Formulario_Cliente')
        .select('consecutivo, documentos')
        .neq('consecutivo', 'FEdiPorInst54568')
        .limit(2);
        
    console.log("Other:", JSON.stringify(other, null, 2));
}

run();
