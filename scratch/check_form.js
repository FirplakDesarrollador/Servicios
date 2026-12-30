const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!supabaseUrl || !supabaseKey) {
    console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY');
    process.exit(1);
}
const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
    // Buscar en formulario_cliente con el consecutivo
    const { data: formCliente, error: errForm } = await supabase
        .from('formulario_cliente')
        .select('*')
        .eq('consecutivo', 'FEdiPorInst54568');
        
    console.log("formulario_cliente para FEdiPorInst54568:", JSON.stringify(formCliente, null, 2));
    
    // Buscar otro servicio que SI haya funcionado para comparar
    const { data: formOtro, error: errOtro } = await supabase
        .from('formulario_cliente')
        .select('consecutivo, documentos')
        .neq('consecutivo', 'FEdiPorInst54568')
        .not('documentos', 'is', null)
        .limit(1);
        
    console.log("Otro formulario_cliente (referencia):", JSON.stringify(formOtro, null, 2));
}

run();
