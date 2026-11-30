const firebase = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/firestore');

// Desativa logs excessivos
setLogLevel('error');

const PROJECT_ID = "agroflow-test-project";

async function runTests() {
    const testEnv = await firebase.initializeTestEnvironment({
        projectId: PROJECT_ID,
        firestore: {
            host: "127.0.0.1",
            port: 8080
        }
    });

    await testEnv.clearFirestore();
    console.log("--- Banco de dados limpo ---");

    const alice = testEnv.authenticatedContext('user_alice');
    const bob = testEnv.authenticatedContext('user_bob');
    const dbAlice = alice.firestore();

    console.log("--- Criando documentos base ---");
    await dbAlice.collection('sensor').doc('MAC_CENTRAL_01').set({
        userId: 'user_alice',
        type: true,
        parentCentralId: '',
        isActive: true
    });

    await dbAlice.collection('sensor').doc('MAC_PERIFERICO_01').set({
        userId: 'user_alice',
        type: false,
        parentCentralId: 'MAC_CENTRAL_01',
        isActive: true
    });
    console.log("✅ Documentos base criados com sucesso\n");

    // TESTE 1: Alice atualiza seu próprio sensor
    try {
        await dbAlice.collection('sensor').doc('MAC_CENTRAL_01').update({
            isActive: false
        });
        console.log("✅ Teste 1: Alice atualizou sua Central.");
    } catch (e) {
        console.error("❌ Teste 1 Falhou:", e.message);
    }

    // TESTE 2: Alice cria um novo periférico vinculado à sua central
    try {
        await dbAlice.collection('sensor').doc('MAC_PERIFERICO_02').set({
            userId: 'user_alice',
            type: false,
            parentCentralId: 'MAC_CENTRAL_01',
            isActive: true
        });
        console.log("✅ Teste 2: Alice criou novo Periférico vinculado à sua Central.");
    } catch (e) {
        console.error("❌ Teste 2 Falhou:", e.message);
    }

    // TESTE 3: Enviar dado (Simulando Central)
    try {
        await dbAlice.collection('sensor_data').add({
            sensorId: 'MAC_PERIFERICO_01',
            centralId: 'MAC_CENTRAL_01',
            percentage: 75,
            sentAt: new Date() // Use Date() simples para o teste de regras
        });
        console.log("✅ Teste 3: Central enviou dados de periférico autorizado.");
    } catch (e) {
        console.error("❌ Teste 3 Falhou:", e.message);
    }

    // TESTE 4: Bob tenta enviar dados para sensor de Alice (Deve falhar)
    const dbBob = bob.firestore();
    try {
        await dbBob.collection('sensor_data').add({
            sensorId: 'MAC_PERIFERICO_01',
            centralId: 'MAC_CENTRAL_01',
            percentage: 10,
            sentAt: new Date()
        });
        console.log("❌ Teste 4 Falhou: Bob conseguiu enviar dados para sensor de Alice!");
    } catch (e) {
        console.log("✅ Teste 4: Bob foi impedido de enviar dados para sensor alheio.");
    }

    // TESTE 5: Bob tenta criar um sensor com MAC diferente (Deve permitir)
    try {
        await dbBob.collection('sensor').doc('MAC_BOB_01').set({
            userId: 'user_bob',
            type: true,
            parentCentralId: '',
            isActive: true
        });
        console.log("✅ Teste 5: Bob conseguiu criar seu próprio sensor.");
    } catch (e) {
        console.error("❌ Teste 5 Falhou:", e.message);
    }

    // TESTE 6: Bob tenta "roubar" o MAC da Alice (Deve falhar)
    try {
        await dbBob.collection('sensor').doc('MAC_CENTRAL_01').set({
            userId: 'user_bob',
            type: true,
            parentCentralId: '',
            isActive: true
        });
        console.log("❌ Teste 6 Falhou: Bob conseguiu sobrescrever o sensor de Alice!");
    } catch (e) {
        console.log("✅ Teste 6: Bob foi impedido de sobrescrever o MAC de Alice.");
    }

    // TESTE 7: Alice tenta criar sensor com MAC que Bob acabou de criar (Deve falhar)
    try {
        await dbAlice.collection('sensor').doc('MAC_BOB_01').set({
            userId: 'user_alice',
            type: false,
            parentCentralId: 'MAC_CENTRAL_01',
            isActive: true
        });
        console.log("❌ Teste 7 Falhou: Alice conseguiu sobrescrever o sensor de Bob!");
    } catch (e) {
        console.log("✅ Teste 7: Alice foi impedida de sobrescrever o MAC de Bob.");
    }

    // TESTE 8: Alice tenta ler dados de Bob (Deve falgar ou permitir baseado nas regras)
    try {
        const bobSensor = await dbAlice.collection('sensor').doc('MAC_BOB_01').get();
        if (bobSensor.exists) {
            console.log("⚠️ Teste 8: Alice conseguiu ler sensor de Bob (verifique regras de leitura)");
        } else {
            console.log("✅ Teste 8: Alice não tem acesso ao sensor de Bob.");
        }
    } catch (e) {
        console.log("✅ Teste 8: Acesso negado para Alice ler sensor de Bob.");
    }

    console.log("\n--- Todos os testes concluídos ---");
    await testEnv.cleanup();
}

runTests().catch(console.error);