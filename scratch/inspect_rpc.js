const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceKey) {
    console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
}
const supabase = createClient(supabaseUrl, serviceKey);

async function inspectRpc() {
    const { data, error } = await supabase.rpc('get_function_def', { func_name: 'create_service_with_details' });
    if (error) {
        // query pg_proc directly via postgres or check other rpcs
        console.log("Could not get via get_function_def, checking views/definitions...");
    } else {
        console.log("RPC definition:", data);
    }
}

inspectRpc();
