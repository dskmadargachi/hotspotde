package `in`.hotspotde.waotp

/**
 * JNI bridge to nodejs-mobile's libnode.so. Node can start only once
 * per process; this is called on a background thread in the :node
 * foreground-service process and blocks until the event loop exits.
 */
object NodeBridge {
    init {
        System.loadLibrary("node")
        System.loadLibrary("node-bridge")
    }

    /** argv[0] is ignored by Node; pass e.g. ["node", mainJsPath, configPath]. */
    external fun startNodeWithArguments(arguments: Array<String>): Int
}
