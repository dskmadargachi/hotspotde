// Minimal JNI bridge: start embedded Node (nodejs-mobile libnode.so)
// with the given arguments. Blocks until Node's event loop exits.
// Node can be started only once per process — the service runs in its
// own :node process and is restarted by killing that process.
#include <jni.h>
#include <node.h>
#include <cstdlib>
#include <cstring>
#include <vector>

extern "C" JNIEXPORT jint JNICALL
Java_in_hotspotde_waotp_NodeBridge_startNodeWithArguments(
    JNIEnv* env, jobject /*thiz*/, jobjectArray arguments) {
  jsize argc = env->GetArrayLength(arguments);
  std::vector<char*> argv;
  argv.reserve(argc + 1);
  for (jsize i = 0; i < argc; i++) {
    auto str = (jstring)env->GetObjectArrayElement(arguments, i);
    const char* chars = env->GetStringUTFChars(str, nullptr);
    argv.push_back(strdup(chars));
    env->ReleaseStringUTFChars(str, chars);
    env->DeleteLocalRef(str);
  }
  argv.push_back(nullptr);
  int exit_code = node::Start(static_cast<int>(argc), argv.data());
  for (char* arg : argv) free(arg);
  return exit_code;
}
